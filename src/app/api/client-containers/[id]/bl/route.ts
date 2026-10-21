export const runtime = 'nodejs'

import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { z } from 'zod'
import { authOptions } from '@/lib/auth-options'
import { prisma } from '@/lib/prisma'
import { isStaffRole } from '@/lib/clientContainers'
import { BL_NUMBER_BASE, containerBlSchema, defaultBlData, type ContainerBlData } from '@/lib/containerBl'
import { renderContainerBlPdf } from '@/lib/pdf/renderContainerBl'
import { deletePhoto, documentKey, putPhoto } from '@/lib/photoStorage'

export const dynamic = 'force-dynamic'

type Params = { params: { id: string } }

// Siguiente número HBLFC{AA}{MM}{SEQ3}; la secuencia es anual, como en LCL.
async function nextBlNumber(): Promise<string> {
  const now = new Date()
  const yy = now.getFullYear().toString().slice(-2)
  const mm = String(now.getMonth() + 1).padStart(2, '0')
  const rows = await prisma.$queryRawUnsafe<{ n: string }[]>(
    `SELECT "blData"->>'hblNumber' AS n FROM container_shipments WHERE "blData"->>'hblNumber' LIKE $1`,
    `${BL_NUMBER_BASE}${yy}%`,
  )
  const max = rows.reduce((acc, r) => Math.max(acc, parseInt(r.n.slice(BL_NUMBER_BASE.length + 4), 10) || 0), 0)
  return `${BL_NUMBER_BASE}${yy}${mm}${String(max + 1).padStart(3, '0')}`
}

// GET — el BL guardado o, la primera vez, un borrador armado con los datos del
// contenedor y del cliente. Solo ADMIN/WORKER.
export async function GET(_request: NextRequest, { params }: Params) {
  try {
    const session = await getServerSession(authOptions)
    if (!session?.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    if (!isStaffRole(session.user.role)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

    const c = await prisma.containerShipment.findUnique({
      where: { id: params.id },
      include: { company: { select: { name: true, address: true, ruc: true, dv: true, phone: true, email: true } } },
    })
    if (!c) return NextResponse.json({ error: 'No encontrado' }, { status: 404 })

    if (c.blData) return NextResponse.json({ data: c.blData, saved: true })

    const user = !c.company && c.userId
      ? await prisma.user.findUnique({ where: { id: c.userId }, select: { name: true, email: true } })
      : null
    const consignee = c.company ?? (user ? { name: user.name ?? '', email: user.email } : null)
    return NextResponse.json({ data: defaultBlData(c, consignee, await nextBlNumber()), saved: false })
  } catch (error) {
    console.error('GET /api/client-containers/[id]/bl error:', error)
    return NextResponse.json({ error: 'Error interno' }, { status: 500 })
  }
}

const postSchema = z.object({
  data: containerBlSchema,
  saveToDocuments: z.boolean().optional().default(false),
  visibleToClient: z.boolean().optional().default(false),
})

// POST — guarda el formulario, genera el PDF y lo devuelve. Con
// saveToDocuments, además lo deja en Documentos (reemplaza la versión anterior
// del mismo HBL para no acumular borradores).
export async function POST(request: NextRequest, { params }: Params) {
  try {
    const session = await getServerSession(authOptions)
    if (!session?.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    if (!isStaffRole(session.user.role)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

    const { data, saveToDocuments, visibleToClient } = postSchema.parse(await request.json())

    const exists = await prisma.containerShipment.count({ where: { id: params.id } })
    if (!exists) return NextResponse.json({ error: 'No encontrado' }, { status: 404 })

    const dup = await prisma.$queryRawUnsafe<{ id: string }[]>(
      `SELECT id FROM container_shipments WHERE "blData"->>'hblNumber' = $1 AND id <> $2 LIMIT 1`,
      data.hblNumber,
      params.id,
    )
    if (dup.length) {
      return NextResponse.json({ error: `El número ${data.hblNumber} ya lo usa otro contenedor` }, { status: 409 })
    }

    await prisma.containerShipment.update({ where: { id: params.id }, data: { blData: data as ContainerBlData as any } })

    const pdf = await renderContainerBlPdf(data)
    const fileName = `HBL ${data.hblNumber}${data.draft ? ' DRAFT' : ''}.pdf`

    if (saveToDocuments) {
      const previous = await prisma.containerDocument.findMany({
        where: { containerShipmentId: params.id, kind: 'BL', name: { startsWith: `HBL ${data.hblNumber}` } },
        select: { id: true, storageKey: true },
      })
      const storageKey = documentKey(params.id, 'pdf')
      await putPhoto(storageKey, pdf, 'application/pdf')
      try {
        await prisma.containerDocument.create({
          data: {
            containerShipmentId: params.id,
            kind: 'BL',
            name: fileName,
            storageKey,
            mimeType: 'application/pdf',
            size: pdf.length,
            visibleToClient,
            uploadedById: session.user.id,
          },
        })
      } catch (err) {
        await deletePhoto(storageKey)
        throw err
      }
      if (previous.length) {
        await prisma.containerDocument.deleteMany({ where: { id: { in: previous.map(p => p.id) } } })
        await Promise.all(previous.map(p => deletePhoto(p.storageKey).catch(() => {})))
      }
    }

    return new NextResponse(new Uint8Array(pdf), {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="${fileName}"`,
      },
    })
  } catch (error: any) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: error.issues[0]?.message || 'Datos inválidos', details: error.issues }, { status: 400 })
    }
    console.error('POST /api/client-containers/[id]/bl error:', error)
    return NextResponse.json({ error: error?.message?.includes('B2') ? error.message : 'No se pudo generar el BL' }, { status: 500 })
  }
}
