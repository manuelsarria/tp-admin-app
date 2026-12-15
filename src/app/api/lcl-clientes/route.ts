import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { z } from 'zod'
import type { ClientContainerStatus } from '@prisma/client'
import { authOptions } from '@/lib/auth-options'
import { prisma } from '@/lib/prisma'
import { CLIENT_CONTAINER_STATUSES, STATUS_LABEL, isStaffRole } from '@/lib/clientContainers'
import { LCL_DOCS_VISIBLES_CLIENTE, lclShipmentSchema, sinDatosInternos } from '@/lib/lclClients'
import { lclClientScope } from '@/lib/cargoPhotoAccess'

export const dynamic = 'force-dynamic'

// GET /api/lcl-clientes?status= — staff ve todos; el cliente (portal) solo los
// suyos, sin datos internos (agente que avisó, notas, avisos enviados).
export async function GET(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions)
    if (!session?.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    const staff = isStaffRole(session.user.role)
    const scope = await lclClientScope(session.user)
    if (!scope) return NextResponse.json({ data: [] })

    const status = request.nextUrl.searchParams.get('status') as ClientContainerStatus | null
    const where: any = { AND: [scope] }
    if (status && CLIENT_CONTAINER_STATUSES.includes(status)) where.AND.push({ status })
    const rows = await prisma.lclShipment.findMany({
      where,
      include: {
        company: { select: { id: true, name: true, company_id: true } },
        _count: { select: { documents: staff ? true : { where: LCL_DOCS_VISIBLES_CLIENTE } } },
        notices: { orderBy: { sentAt: 'desc' }, take: 1, select: { sentAt: true } },
      },
      orderBy: [{ eta: 'desc' }],
      take: 500,
    })
    const userIds = rows.filter(r => !r.company && r.userId).map(r => r.userId!)
    const users = userIds.length
      ? await prisma.user.findMany({ where: { id: { in: userIds } }, select: { id: true, name: true, mailbox: true } })
      : []
    const byUser = new Map(users.map(u => [u.id, u]))
    return NextResponse.json({
      data: rows.map(({ notices, ...r }) => {
        const row = {
          ...r,
          clientName: r.company?.name ?? (r.userId ? byUser.get(r.userId)?.name : null) ?? null,
          clientCode: r.company?.company_id ?? (r.userId ? byUser.get(r.userId)?.mailbox : null) ?? null,
          lastNoticeAt: notices[0]?.sentAt ?? null,
        }
        return staff ? row : sinDatosInternos(row)
      }),
    })
  } catch (error) {
    console.error('GET /api/lcl-clientes error:', error)
    return NextResponse.json({ error: 'Error interno' }, { status: 500 })
  }
}

// POST /api/lcl-clientes — solo ADMIN/WORKER
export async function POST(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions)
    if (!session?.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    if (!isStaffRole(session.user.role)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

    const { companyId, userId, departureDate, eta, status: statusIn, source, ...input } = lclShipmentSchema.parse(await request.json())
    if (!companyId && !userId) {
      return NextResponse.json({ error: 'Asigna el LCL a un cliente (empresa o usuario)' }, { status: 400 })
    }
    const status = statusIn ?? 'IN_TRANSIT'

    const created = await prisma.lclShipment.create({
      data: {
        ...input,
        companyId: companyId || null,
        userId: userId || null,
        itemType: userId && !companyId ? 'user' : 'company',
        status,
        source: source ?? (input.lclBookingId ? 'TP' : 'AGENTE'),
        departureDate: new Date(departureDate),
        eta: new Date(eta),
        events: {
          create: {
            status,
            title: `LCL registrado — ${STATUS_LABEL[status]}`,
            location: input.portOfLoading,
            occurredAt: new Date(),
            createdById: session.user.id,
          },
        },
      },
    })
    return NextResponse.json(created, { status: 201 })
  } catch (error: any) {
    if (error instanceof z.ZodError) return NextResponse.json({ error: error.issues[0]?.message || 'Datos inválidos' }, { status: 400 })
    if (error?.code === 'P2002') {
      const target = String(error?.meta?.target ?? '')
      return NextResponse.json({ error: target.includes('lclBookingId') ? 'Ese HBL ya tiene un LCL de cliente' : 'Ya existe un LCL con ese HBL' }, { status: 409 })
    }
    console.error('POST /api/lcl-clientes error:', error)
    return NextResponse.json({ error: 'Error interno' }, { status: 500 })
  }
}
