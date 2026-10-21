export const dynamic = 'force-dynamic'

import { NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth-options'
import { loadBoletinContainers } from '@/lib/boletin'

// GET — contenedores activos (MBL consolidados + directos) con sus líneas por
// cliente, el correo resuelto de cada una y la fecha del último boletín.
export async function GET() {
  try {
    const session = await getServerSession(authOptions)
    if (!session || !['ADMIN', 'WORKER'].includes(session.user.role)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const containers = await loadBoletinContainers()

    // Pendientes: sin boletín en 7+ días (o nunca). Un MBL abierto todavía se está llenando.
    const pendingCount = containers.filter(c =>
      c.status !== 'OPEN' && (c.daysSinceLastBulletin === null || c.daysSinceLastBulletin >= 7)
    ).length

    return NextResponse.json({ containers, pendingCount })
  } catch (error) {
    console.error('GET /api/boletin error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
