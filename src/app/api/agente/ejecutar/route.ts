export const dynamic = 'force-dynamic'
export const maxDuration = 300

import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth-options'
import { prisma } from '@/lib/prisma'
import { runAgente } from '@/lib/agente'

const ROLES = ['ADMIN', 'WORKER']

// GET — últimas corridas del agente
export async function GET() {
  const session = await getServerSession(authOptions)
  if (!session || !ROLES.includes(session.user.role)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const ejecuciones = await prisma.agenteEjecucion.findMany({ orderBy: { iniciadoAt: 'desc' }, take: 10 })
  const desde = new Date(); desde.setDate(1); desde.setHours(0, 0, 0, 0)
  const mes = await prisma.agenteEjecucion.aggregate({ where: { iniciadoAt: { gte: desde } }, _sum: { costoUsd: true } })
  return NextResponse.json({ ejecuciones, costoMesUsd: mes._sum.costoUsd ?? 0 })
}

// POST — correr el agente ahora. { boletin: true } prepara también el boletín.
export async function POST(request: NextRequest) {
  const session = await getServerSession(authOptions)
  if (!session || !ROLES.includes(session.user.role)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const body = await request.json().catch(() => ({}))
  try {
    const result = await runAgente({ origen: 'MANUAL', forzarBoletin: !!body?.boletin, sinResumen: true })
    return NextResponse.json({ ok: true, ...result })
  } catch (error: any) {
    console.error('POST /api/agente/ejecutar error:', error)
    return NextResponse.json({ error: error?.message || 'Error al correr el agente' }, { status: 500 })
  }
}
