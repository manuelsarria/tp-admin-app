import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { z } from 'zod'
import type { ClientContainerStatus } from '@prisma/client'
import { authOptions } from '@/lib/auth-options'
import { prisma } from '@/lib/prisma'
import { clientContainerScope } from '@/lib/cargoPhotoAccess'
import { CLIENT_CONTAINER_STATUSES, STATUS_LABEL, clientContainerSchema, isStaffRole } from '@/lib/clientContainers'

export const dynamic = 'force-dynamic'

// GET /api/client-containers?q=&status=&companyId=
// Staff ve todos; el cliente solo los suyos (mismo alcance que el resto de la app).
export async function GET(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions)
    if (!session?.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    const scope = await clientContainerScope(session.user)
    if (!scope) return NextResponse.json({ data: [] })

    const sp = request.nextUrl.searchParams
    const q = sp.get('q')?.trim()
    const status = sp.get('status') as ClientContainerStatus | null
    const companyId = sp.get('companyId')

    const where: any = { AND: [scope] }
    if (status && CLIENT_CONTAINER_STATUSES.includes(status)) where.AND.push({ status })
    if (companyId && isStaffRole(session.user.role)) where.AND.push({ companyId })
    if (q) {
      where.AND.push({
        OR: ['blNumber', 'containerNumber', 'bookingNumber', 'vessel', 'shippingLine', 'portOfLoading', 'portOfDischarge', 'notes']
          .map(f => ({ [f]: { contains: q, mode: 'insensitive' } }))
          .concat([{ company: { name: { contains: q, mode: 'insensitive' } } } as any]),
      })
    }

    const rows = await prisma.containerShipment.findMany({
      where,
      omit: { blData: true }, // borrador interno del BL de TP
      include: {
        company: { select: { id: true, name: true, company_id: true } },
        // El cliente solo cuenta los documentos visibles para él.
        _count: { select: { documents: isStaffRole(session.user.role) ? true : { where: { visibleToClient: true } }, photos: true } },
      },
      orderBy: [{ eta: 'desc' }],
      take: 500,
    })
    return NextResponse.json({ data: rows })
  } catch (error) {
    console.error('GET /api/client-containers error:', error)
    return NextResponse.json({ error: 'Error interno' }, { status: 500 })
  }
}

// POST /api/client-containers — solo ADMIN/WORKER
export async function POST(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions)
    if (!session?.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    if (!isStaffRole(session.user.role)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

    const input = clientContainerSchema.parse(await request.json())
    if (!input.companyId && !input.userId) {
      return NextResponse.json({ error: 'Asigna el contenedor a un cliente (empresa o usuario)' }, { status: 400 })
    }
    const status = input.status ?? 'IN_TRANSIT'

    const created = await prisma.containerShipment.create({
      data: {
        blNumber: input.blNumber,
        companyId: input.companyId || null,
        userId: input.userId || null,
        itemType: input.userId && !input.companyId ? 'user' : 'company',
        status,
        containerNumber: input.containerNumber,
        containerType: input.containerType,
        sealNumber: input.sealNumber,
        shippingLine: input.shippingLine,
        bookingNumber: input.bookingNumber,
        vessel: input.vessel,
        voyage: input.voyage,
        portOfLoading: input.portOfLoading,
        portOfDischarge: input.portOfDischarge,
        departureDate: new Date(input.departureDate),
        eta: new Date(input.eta),
        arrivedAt: input.arrivedAt,
        totalCbm: input.totalCbm,
        cargoAmount: input.cargoAmount,
        totalWeight: input.totalWeight,
        notes: input.notes,
        events: {
          create: {
            status,
            title: `Contenedor registrado — ${STATUS_LABEL[status]}`,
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
    if (error?.code === 'P2002') return NextResponse.json({ error: 'Ya existe un contenedor con ese BL' }, { status: 409 })
    console.error('POST /api/client-containers error:', error)
    return NextResponse.json({ error: 'Error interno' }, { status: 500 })
  }
}
