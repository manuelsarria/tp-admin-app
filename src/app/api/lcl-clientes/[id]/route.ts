import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { z } from 'zod'
import { authOptions } from '@/lib/auth-options'
import { prisma } from '@/lib/prisma'
import { STATUS_LABEL, isStaffRole } from '@/lib/clientContainers'
import { LCL_DOCS_VISIBLES_CLIENTE, lclShipmentUpdateSchema, sinDatosInternos } from '@/lib/lclClients'
import { lclClientScope } from '@/lib/cargoPhotoAccess'
import { avisosEnviados } from '@/lib/agente/avisos'
import { clientEmailsFor } from '@/lib/lclNotice'
import { deletePhoto } from '@/lib/photoStorage'

export const dynamic = 'force-dynamic'

type Params = { params: { id: string } }

// GET /api/lcl-clientes/[id] — ficha completa. Staff ve todo; el cliente solo
// su LCL (404 si no es suyo), sin eventos ni documentos internos y sin datos
// del agente, notas ni avisos enviados.
export async function GET(_request: NextRequest, { params }: Params) {
  try {
    const session = await getServerSession(authOptions)
    if (!session?.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    const staff = isStaffRole(session.user.role)
    const scope = await lclClientScope(session.user)
    if (!scope) return NextResponse.json({ error: 'No encontrado' }, { status: 404 })

    const s = await prisma.lclShipment.findFirst({
      where: { AND: [scope, { id: params.id }] },
      include: {
        company: { select: { id: true, name: true, company_id: true } },
        events: {
          where: staff ? {} : { visibleToClient: true },
          orderBy: { occurredAt: 'desc' },
          include: { createdBy: { select: { name: true } } },
        },
        documents: {
          where: staff ? {} : LCL_DOCS_VISIBLES_CLIENTE,
          orderBy: { createdAt: 'desc' },
          include: { uploadedBy: { select: { name: true } } },
        },
        notices: { orderBy: { sentAt: 'desc' }, include: { sentBy: { select: { name: true } } } },
      },
    })
    if (!s) return NextResponse.json({ error: 'No encontrado' }, { status: 404 })

    const user = s.userId ? await prisma.user.findUnique({ where: { id: s.userId }, select: { name: true, mailbox: true } }) : null
    const booking = staff && s.lclBookingId
      ? await prisma.lclBooking.findUnique({ where: { id: s.lclBookingId }, select: { id: true, hblNumber: true } })
      : null

    const ficha = {
      ...s,
      clientName: s.company?.name ?? user?.name ?? null,
      clientCode: s.company?.company_id ?? user?.mailbox ?? null,
      clientEmails: staff ? await clientEmailsFor(s) : [],
      booking,
      events: s.events.map(e => ({ ...e, createdBy: staff ? e.createdBy?.name ?? null : null })),
      documents: s.documents.map(d => ({
        id: d.id,
        kind: d.kind,
        name: d.name,
        mimeType: d.mimeType,
        size: d.size,
        visibleToClient: d.visibleToClient,
        createdAt: d.createdAt,
        uploadedBy: staff ? d.uploadedBy?.name ?? null : null,
        url: `/api/lcl-clientes/${s.id}/documents/${d.id}/file`,
      })),
      notices: s.notices.map(n => ({ ...n, sentBy: n.sentBy?.name ?? null })),
      avisos: await avisosEnviados('LCL', s.id),
      canEdit: staff,
    }
    return NextResponse.json(staff ? ficha : sinDatosInternos(ficha))
  } catch (error) {
    console.error('GET /api/lcl-clientes/[id] error:', error)
    return NextResponse.json({ error: 'Error interno' }, { status: 500 })
  }
}

// PATCH — un cambio de estado queda en la línea de tiempo.
export async function PATCH(request: NextRequest, { params }: Params) {
  try {
    const session = await getServerSession(authOptions)
    if (!session?.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    if (!isStaffRole(session.user.role)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

    const raw = await request.json()
    const parsed = lclShipmentUpdateSchema.parse(raw)
    // Solo lo que vino: `.partial()` rellenaría con 0/null lo no enviado y lo borraría.
    const input = Object.fromEntries(
      Object.entries(parsed).filter(([k]) => Object.prototype.hasOwnProperty.call(raw ?? {}, k)),
    ) as typeof parsed
    const current = await prisma.lclShipment.findUnique({ where: { id: params.id }, select: { status: true } })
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

    const updated = await prisma.lclShipment.update({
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
    if (error?.code === 'P2002') return NextResponse.json({ error: 'Ya existe un LCL con ese HBL' }, { status: 409 })
    console.error('PATCH /api/lcl-clientes/[id] error:', error)
    return NextResponse.json({ error: 'Error interno' }, { status: 500 })
  }
}

// DELETE — solo ADMIN. Borra también sus documentos en Backblaze.
export async function DELETE(_request: NextRequest, { params }: Params) {
  try {
    const session = await getServerSession(authOptions)
    if (!session?.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    if (session.user.role !== 'ADMIN') return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

    const s = await prisma.lclShipment.findUnique({ where: { id: params.id }, include: { documents: { select: { storageKey: true } } } })
    if (!s) return NextResponse.json({ error: 'No encontrado' }, { status: 404 })
    await prisma.lclShipment.delete({ where: { id: s.id } })
    await Promise.all(s.documents.map(d => deletePhoto(d.storageKey)))
    return NextResponse.json({ ok: true })
  } catch (error) {
    console.error('DELETE /api/lcl-clientes/[id] error:', error)
    return NextResponse.json({ error: 'Error interno' }, { status: 500 })
  }
}
