export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth-options'
import { prisma } from '@/lib/prisma'

// GET — correos del agente. ?estado=PENDIENTE (default) | HISTORIAL
export async function GET(request: NextRequest) {
  const session = await getServerSession(authOptions)
  if (!session || !['ADMIN', 'WORKER'].includes(session.user.role)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  const historial = request.nextUrl.searchParams.get('estado') === 'HISTORIAL'
  const correos = await prisma.agenteCorreo.findMany({
    where: historial ? { estado: { not: 'PENDIENTE' } } : { estado: 'PENDIENTE' },
    orderBy: historial ? { revisadoAt: 'desc' } : [{ tipo: 'desc' }, { eta: 'asc' }],
    take: historial ? 100 : 500,
    select: {
      id: true, tipo: true, estado: true, numero: true, cliente: true, destinatarios: true,
      asunto: true, notaAgente: true, embarqueKind: true, eta: true, error: true, creadoAt: true, revisadoAt: true, revisadoPor: true,
    },
  })
  return NextResponse.json({ correos })
}
