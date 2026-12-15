import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { z } from 'zod'
import { authOptions } from '@/lib/auth-options'
import { prisma } from '@/lib/prisma'
import { clientContainerScope, photoDto } from '@/lib/cargoPhotoAccess'
import { STATUS_LABEL, clientContainerUpdateSchema, isStaffRole } from '@/lib/clientContainers'
import { deletePhoto } from '@/lib/photoStorage'
import { avisosEnviados } from '@/lib/agente/avisos'

export const dynamic = 'force-dynamic'

type Params = { params: { id: string } }

// GET /api/client-containers/[id] — ficha completa. El cliente no ve los
// eventos ni documentos internos, y 404 si el contenedor no es suyo.
export async function GET(_request: NextRequest, { params }: Params) {
  try {
    const session = await getServerSession(authOptions)
    if (!session?.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    const scope = await clientContainerScope(session.user)
    if (!scope) return NextResponse.json({ error: 'No encontrado' }, { status: 404 })

    const staff = isStaffRole(session.user.role)
    const onlyVisible = staff ? {} : { visibleToClient: true }
    const c = await prisma.containerShipment.findFirst({
      where: { ...scope, id: params.id },
      omit: { blData: true }, // borrador interno del BL; el diálogo lo pide a /bl
      include: {
        company: { select: { id: true, name: true, company_id: true } },
        events: {
          where: onlyVisible,
          orderBy: { occurredAt: 'desc' },
          include: { createdBy: { select: { name: true } } },
        },
        documents: {
          where: onlyVisible,
          orderBy: { createdAt: 'desc' },
          include: { uploadedBy: { select: { name: true } } },
        },
        photos: { orderBy: { createdAt: 'asc' }, include: { uploadedBy: { select: { name: true } } } },
      },
    })
    if (!c) return NextResponse.json({ error: 'No encontrado' }, { status: 404 })

    const lastBulletin = await prisma.boletinEnvio.findFirst({
      where: { lclContainerId: c.id },
      orderBy: { enviadoAt: 'desc' },
      select: { enviadoAt: true, enviadoPor: true },
    })

    const user = c.userId ? await prisma.user.findUnique({ where: { id: c.userId }, select: { name: true, mailbox: true } }) : null

    return NextResponse.json({
      ...c,
      clientName: c.company?.name ?? user?.name ?? null,
      clientCode: c.company?.company_id ?? user?.mailbox ?? null,
      events: c.events.map(e => ({ ...e, createdBy: e.createdBy?.name ?? null })),
      documents: c.documents.map(d => ({
        id: d.id,
        kind: d.kind,
        name: d.name,
        mimeType: d.mimeType,
        size: d.size,
        visibleToClient: d.visibleToClient,
        createdAt: d.createdAt,
        uploadedBy: d.uploadedBy?.name ?? null,
        url: `/api/client-containers/${c.id}/documents/${d.id}/file`,
      })),
      photos: c.photos.map(photoDto),
      lastBulletin: staff ? lastBulletin : null,
      avisos: await avisosEnviados('CONTENEDOR', c.id),
      canEdit: staff,
    })
  } catch (error) {
    console.error('GET /api/client-containers/[id] error:', error)
    return NextResponse.json({ error: 'Error interno' }, { status: 500 })
  }
}

// PATCH — solo ADMIN/WORKER. Un cambio de estado queda en la línea de tiempo.
export async function PATCH(request: NextRequest, { params }: Params) {
  try {
    const session = await getServerSession(authOptions)
    if (!session?.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    if (!isStaffRole(session.user.role)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

    const raw = await request.json()
    const parsed = clientContainerUpdateSchema.parse(raw)
    // Solo lo que vino en la petición: `.partial()` de Zod igual aplica los
    // .default()/.transform() y rellenaría con 0/null los campos no enviados,
    // borrándolos (el mismo error que ya borró las paradas de las rutas).
    const input = Object.fromEntries(
      Object.entries(parsed).filter(([k]) => Object.prototype.hasOwnProperty.call(raw ?? {}, k)),
    ) as typeof parsed
    const current = await prisma.containerShipment.findUnique({ where: { id: params.id }, select: { status: true } })
    if (!current) return NextResponse.json({ error: 'No encontrado' }, { status: 404 })

    const { statusNote, statusLocation, departureDate, eta, companyId, userId, ...rest } = input
    const data: any = { ...rest }
    if (departureDate) data.departureDate = new Date(departureDate)
    if (eta) data.eta = new Date(eta)
    if (companyId !== undefined || userId !== undefined) {
      data.companyId = companyId || null
      data.userId = userId || null
      data.itemType = userId && !companyId ? 'user' : 'company'
    }
    const statusChanged = input.status && input.status !== current.status
    if (statusChanged && input.status === 'ARRIVED' && rest.arrivedAt === undefined) data.arrivedAt = new Date()

    const updated = await prisma.containerShipment.update({
      where: { id: params.id },
      data: {
        ...data,
        ...(statusChanged && {
          events: {
            create: {
              status: input.status!,
              title: STATUS_LABEL[input.status!],
              location: statusLocation || null,
              note: statusNote || null,
              occurredAt: new Date(),
              createdById: session.user.id,
            },
          },
        }),
      },
    })
    return NextResponse.json(updated)
  } catch (error: any) {
    if (error instanceof z.ZodError) return NextResponse.json({ error: error.issues[0]?.message || 'Datos inválidos' }, { status: 400 })
    if (error?.code === 'P2002') return NextResponse.json({ error: 'Ya existe un contenedor con ese BL' }, { status: 409 })
    console.error('PATCH /api/client-containers/[id] error:', error)
    return NextResponse.json({ error: 'Error interno' }, { status: 500 })
  }
}

// DELETE — solo ADMIN. Borra también sus archivos en Backblaze.
export async function DELETE(_request: NextRequest, { params }: Params) {
  try {
    const session = await getServerSession(authOptions)
    if (!session?.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    if (session.user.role !== 'ADMIN') return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

    const c = await prisma.containerShipment.findUnique({
      where: { id: params.id },
      include: { documents: { select: { storageKey: true } }, photos: { select: { storageKey: true, thumbKey: true } } },
    })
    if (!c) return NextResponse.json({ error: 'No encontrado' }, { status: 404 })

    await prisma.containerShipment.delete({ where: { id: c.id } })
    const keys = [...c.documents.map(d => d.storageKey), ...c.photos.flatMap(p => [p.storageKey, p.thumbKey])].filter(Boolean) as string[]
    await Promise.all(keys.map(deletePhoto))
    return NextResponse.json({ ok: true })
  } catch (error) {
    console.error('DELETE /api/client-containers/[id] error:', error)
    return NextResponse.json({ error: 'Error interno' }, { status: 500 })
  }
}
