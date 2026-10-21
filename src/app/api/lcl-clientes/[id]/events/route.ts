import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { z } from 'zod'
import { authOptions } from '@/lib/auth-options'
import { prisma } from '@/lib/prisma'
import { eventSchema, isStaffRole } from '@/lib/clientContainers'

export const dynamic = 'force-dynamic'

// POST /api/lcl-clientes/[id]/events — agrega un hito a la línea de tiempo.
// Si trae estado, el contenedor pasa a ese estado.
export async function POST(request: NextRequest, { params }: { params: { id: string } }) {
  try {
    const session = await getServerSession(authOptions)
    if (!session?.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    if (!isStaffRole(session.user.role)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

    const input = eventSchema.parse(await request.json())
    const exists = await prisma.lclShipment.count({ where: { id: params.id } })
    if (!exists) return NextResponse.json({ error: 'No encontrado' }, { status: 404 })

    const occurredAt = new Date(input.occurredAt)
    const [event] = await prisma.$transaction([
      prisma.lclShipmentEvent.create({
        data: {
          lclShipmentId: params.id,
          status: input.status ?? null,
          title: input.title,
          location: input.location,
          note: input.note,
          occurredAt,
          visibleToClient: input.visibleToClient,
          createdById: session.user.id,
        },
      }),
      ...(input.status
        ? [prisma.lclShipment.update({
            where: { id: params.id },
            data: { status: input.status, ...(input.status === 'ARRIVED' && { arrivedAt: occurredAt }) },
          })]
        : []),
    ])
    return NextResponse.json(event, { status: 201 })
  } catch (error: any) {
    if (error instanceof z.ZodError) return NextResponse.json({ error: error.issues[0]?.message || 'Datos inválidos' }, { status: 400 })
    console.error('POST /api/lcl-clientes/[id]/events error:', error)
    return NextResponse.json({ error: 'Error interno' }, { status: 500 })
  }
}
