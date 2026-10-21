export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth-options'

// Contenedores manuales del tablero global (FCL, PBOX, LCL propio, etc.).
// Solo ADMIN/WORKER.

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

export async function GET() {
  const session = await getServerSession(authOptions)
  if (!session || !['ADMIN', 'WORKER'].includes(session.user.role)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  const containers = await prisma.trackedContainer.findMany({ orderBy: { createdAt: 'desc' } })
  return NextResponse.json(containers)
}

export async function POST(request: NextRequest) {
  const session = await getServerSession(authOptions)
  if (!session || !['ADMIN', 'WORKER'].includes(session.user.role)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const body = await request.json()
  if (!body.clientCargo || !String(body.clientCargo).trim()) {
    return NextResponse.json({ error: 'Cliente y carga es obligatorio' }, { status: 400 })
  }

  const created = await prisma.trackedContainer.create({
    data: {
      method: body.method || 'FCL',
      clientCargo: String(body.clientCargo).trim(),
      bl: body.bl || null,
      carrier: body.carrier || null,
      containerNumber: body.containerNumber || null,
      vessel: body.vessel || null,
      voyage: body.voyage || null,
      pol: body.pol || null,
      pod: body.pod || null,
      casillero: body.casillero || null,
      cbm: parseNum(body.cbm),
      etd: parseDate(body.etd),
      eta: parseDate(body.eta),
      status: body.status || 'PENDIENTE',
      notes: body.notes || null,
      createdById: session.user.id || null,
    },
  })
  return NextResponse.json(created, { status: 201 })
}
