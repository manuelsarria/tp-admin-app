export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth-options'

const parseDate = (v: unknown): Date | null => {
  if (!v || typeof v !== 'string') return null
  const d = new Date(v)
  return isNaN(d.getTime()) ? null : d
}

const parseNum = (v: unknown): number | null => {
  if (v === '' || v === null || v === undefined) return null
  const n = Number(v)
  return isNaN(n) ? null : n
}

export async function PUT(request: NextRequest, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions)
  if (!session || !['ADMIN', 'WORKER'].includes(session.user.role)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const body = await request.json()
  const data: Record<string, unknown> = {}
  for (const f of ['method', 'clientCargo', 'bl', 'carrier', 'containerNumber', 'vessel', 'voyage', 'pol', 'pod', 'casillero', 'status', 'notes']) {
    if (body[f] !== undefined) data[f] = body[f] || (f === 'method' || f === 'status' || f === 'clientCargo' ? body[f] : null)
  }
  if (body.cbm !== undefined) data.cbm = parseNum(body.cbm)
  if (body.etd !== undefined) data.etd = parseDate(body.etd)
  if (body.eta !== undefined) data.eta = parseDate(body.eta)

  const updated = await prisma.trackedContainer.update({ where: { id: params.id }, data })
  return NextResponse.json(updated)
}

export async function DELETE(_req: NextRequest, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions)
  if (!session || !['ADMIN', 'WORKER'].includes(session.user.role)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  await prisma.trackedContainer.delete({ where: { id: params.id } })
  return NextResponse.json({ ok: true })
}
