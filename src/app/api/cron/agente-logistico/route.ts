export const dynamic = 'force-dynamic'
export const maxDuration = 300

import { NextRequest, NextResponse } from 'next/server'
import { runAgente } from '@/lib/agente'

/**
 * Agente logístico diario (8:00 Panamá, cron del servidor).
 * Header `Authorization: Bearer ${CRON_SECRET}`.
 */
export async function POST(request: NextRequest) {
  const expected = process.env.CRON_SECRET
  if (!expected) return NextResponse.json({ error: 'CRON_SECRET not configured' }, { status: 500 })
  if (request.headers.get('authorization') !== `Bearer ${expected}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  try {
    const result = await runAgente({ origen: 'CRON' })
    return NextResponse.json({ ok: true, ...result })
  } catch (error: any) {
    console.error('[cron agente-logistico] error:', error)
    return NextResponse.json({ ok: false, error: error?.message || 'Error' }, { status: 500 })
  }
}
