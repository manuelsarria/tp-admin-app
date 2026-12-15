import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth-options'
import { prisma } from '@/lib/prisma'
import { DOCUMENT_TYPES, MAX_DOCUMENT_SIZE, isStaffRole, sniffDocument } from '@/lib/clientContainers'
import { LCL_DOCUMENT_KINDS as DOCUMENT_KINDS, LCL_DOC_KINDS_SOLO_TP } from '@/lib/lclClients'
import { deletePhoto, lclDocumentKey, putPhoto } from '@/lib/photoStorage'

export const dynamic = 'force-dynamic'

// POST /api/lcl-clientes/[id]/documents (multipart: file, kind, visibleToClient)
// BL, factura, packing list… en Backblaze (bucket privado). Solo ADMIN/WORKER.
export async function POST(request: NextRequest, { params }: { params: { id: string } }) {
  try {
    const session = await getServerSession(authOptions)
    if (!session?.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    if (!isStaffRole(session.user.role)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

    const exists = await prisma.lclShipment.count({ where: { id: params.id } })
    if (!exists) return NextResponse.json({ error: 'No encontrado' }, { status: 404 })

    const form = await request.formData()
    const file = form.get('file')
    if (!(file instanceof File)) return NextResponse.json({ error: 'Falta el archivo' }, { status: 400 })
    if (file.size > MAX_DOCUMENT_SIZE) return NextResponse.json({ error: 'El archivo pesa más de 25 MB' }, { status: 400 })

    const buf = Buffer.from(await file.arrayBuffer())
    const mimeType = sniffDocument(buf)
    if (!mimeType) return NextResponse.json({ error: 'Solo PDF o imágenes (JPG, PNG, WEBP)' }, { status: 400 })

    const kindIn = String(form.get('kind') || 'OTRO')
    const kind = (DOCUMENT_KINDS as readonly string[]).includes(kindIn) ? kindIn : 'OTRO'
    const name = (file.name || `documento.${DOCUMENT_TYPES[mimeType]}`).slice(0, 200)
    const storageKey = lclDocumentKey(params.id, DOCUMENT_TYPES[mimeType])

    await putPhoto(storageKey, buf, mimeType)
    try {
      const doc = await prisma.lclShipmentDocument.create({
        data: {
          lclShipmentId: params.id,
          kind,
          name,
          storageKey,
          mimeType,
          size: buf.length,
          // Por defecto solo admin; el aviso original del agente nunca lo ve el cliente.
          visibleToClient: form.get('visibleToClient') === 'true' && !(LCL_DOC_KINDS_SOLO_TP as readonly string[]).includes(kind),
          uploadedById: session.user.id,
        },
      })
      return NextResponse.json({ id: doc.id }, { status: 201 })
    } catch (err) {
      await deletePhoto(storageKey)
      throw err
    }
  } catch (error: any) {
    console.error('POST /api/lcl-clientes/[id]/documents error:', error)
    return NextResponse.json({ error: error?.message?.includes('B2') ? error.message : 'No se pudo guardar el documento' }, { status: 500 })
  }
}
