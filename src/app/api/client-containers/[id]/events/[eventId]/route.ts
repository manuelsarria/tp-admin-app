import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth-options'
import { prisma } from '@/lib/prisma'
import { isStaffRole } from '@/lib/clientContainers'

export const dynamic = 'force-dynamic'

type Params = { params: { id: string; eventId: string } }

// PATCH — mostrar u ocultar el hito al cliente.
export async function PATCH(request: NextRequest, { params }: Params) {
  const session = await getServerSession(authOptions)
  if (!session?.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!isStaffRole(session.user.role)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  const body = await request.json().catch(() => ({}))
  const res = await prisma.containerShipmentEvent.updateMany({
    where: { id: params.eventId, containerShipmentId: params.id },
    data: { visibleToClient: !!body.visibleToClient },
  })
  if (!res.count) return NextResponse.json({ error: 'No encontrado' }, { status: 404 })
  return NextResponse.json({ ok: true })
}

export async function DELETE(_request: NextRequest, { params }: Params) {
  const session = await getServerSession(authOptions)
  if (!session?.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!isStaffRole(session.user.role)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  const res = await prisma.containerShipmentEvent.deleteMany({ where: { id: params.eventId, containerShipmentId: params.id } })
  if (!res.count) return NextResponse.json({ error: 'No encontrado' }, { status: 404 })
  return NextResponse.json({ ok: true })
}
