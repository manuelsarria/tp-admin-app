export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth-options'

/**
 * Contenedores — tablero global de TODOS los contenedores que maneja TP.
 *
 * Une dos fuentes:
 *  - MBL    (LclContainer): contenedores consolidados del flujo HBL/MBL.
 *  - MANUAL (TrackedContainer): cualquier otro contenedor que se agrega a mano
 *    para darle seguimiento — FCL, PBOX (casillero), LCL propio, etc.
 *
 * La carga de almacén por casillero (FclShipment / tracking de bodega) NO va
 * aquí — eso vive en "Admin Carga".
 */

interface GlobalContainer {
  id: string
  source: 'MBL' | 'MANUAL'
  method: string             // MBL | FCL | PBOX | LCL | LCL_PROPIO | OTRO
  reference: string          // MBL# o BL/CT
  client: string | null      // cliente y carga (manual)
  containerNumber: string | null
  containerType: string | null
  carrier: string | null     // naviera (manual)
  vessel: string | null
  voyage: string | null
  pol: string | null
  pod: string | null
  casillero: string | null
  etd: string | null
  eta: string | null
  status: string | null
  bookingsCount: number      // HBL dentro del contenedor (MBL)
  totalCbm: number | null
  totalWeight: number | null
  notes: string | null
  detailUrl: string | null   // null para manuales (se editan inline)
  createdAt: string
}

export async function GET(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions)
    if (!session || !['ADMIN', 'WORKER'].includes(session.user.role)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { searchParams } = request.nextUrl
    const search = (searchParams.get('search') || '').trim().toLowerCase()
    const podFilter = (searchParams.get('pod') || '').trim().toLowerCase()
    const methodFilter = (searchParams.get('method') || '').trim()

    const [mblContainers, manualContainers] = await Promise.all([
      prisma.lclContainer.findMany({
        include: { bookings: { select: { id: true, cbm: true, grossWeightKg: true } } },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.trackedContainer.findMany({ orderBy: { createdAt: 'desc' } }),
    ])

    let items: GlobalContainer[] = []

    // ---- MBL (LclContainer) ----
    for (const c of mblContainers) {
      const totalCbm = c.bookings.reduce((s, b) => s + (b.cbm ?? 0), 0)
      const totalWeight = c.bookings.reduce((s, b) => s + (b.grossWeightKg ?? 0), 0)
      items.push({
        id: c.id,
        source: 'MBL',
        method: 'MBL',
        reference: c.mblNumber,
        client: null,
        containerNumber: c.containerNumber,
        containerType: c.containerType,
        carrier: null,
        vessel: c.vessel,
        voyage: c.voyage,
        pol: c.portOfLoading,
        pod: c.portOfDischarge,
        casillero: null,
        etd: c.etd ? c.etd.toISOString() : null,
        eta: c.eta ? c.eta.toISOString() : null,
        status: c.status,
        bookingsCount: c.bookings.length,
        totalCbm: totalCbm || null,
        totalWeight: totalWeight || null,
        notes: c.notes,
        detailUrl: `/dashboard/freight/lcl/containers/${c.id}`,
        createdAt: c.createdAt.toISOString(),
      })
    }

    // ---- MANUAL (TrackedContainer) ----
    for (const t of manualContainers) {
      items.push({
        id: t.id,
        source: 'MANUAL',
        method: t.method,
        reference: t.bl || t.containerNumber || t.clientCargo,
        client: t.clientCargo,
        containerNumber: t.containerNumber,
        containerType: null,
        carrier: t.carrier,
        vessel: t.vessel,
        voyage: t.voyage,
        pol: t.pol,
        pod: t.pod,
        casillero: t.casillero,
        etd: t.etd ? t.etd.toISOString() : null,
        eta: t.eta ? t.eta.toISOString() : null,
        status: t.status,
        bookingsCount: 0,
        totalCbm: t.cbm,
        totalWeight: null,
        notes: t.notes,
        detailUrl: null,
        createdAt: t.createdAt.toISOString(),
      })
    }

    // ---- Filtros en memoria ----
    if (methodFilter) {
      items = methodFilter === 'MBL'
        ? items.filter(i => i.source === 'MBL')
        : items.filter(i => i.method === methodFilter)
    }
    if (search) {
      items = items.filter(i =>
        [i.reference, i.containerNumber, i.vessel, i.carrier, i.client, i.casillero]
          .some(v => v && v.toLowerCase().includes(search))
      )
    }
    if (podFilter) {
      items = items.filter(i => i.pod && i.pod.toLowerCase().includes(podFilter))
    }

    // ---- Orden por ETA ascendente (sin ETA al final) ----
    items.sort((a, b) => {
      if (!a.eta && !b.eta) return 0
      if (!a.eta) return 1
      if (!b.eta) return -1
      return new Date(a.eta).getTime() - new Date(b.eta).getTime()
    })

    // ---- Stats (ciclo de vida del contenedor) ----
    const now = Date.now()
    const DAY = 86_400_000
    const stats = {
      total: items.length,
      inTransit: items.filter(i => i.eta && new Date(i.eta).getTime() >= now).length,
      arriving7: items.filter(i => {
        if (!i.eta) return false
        const days = (new Date(i.eta).getTime() - now) / DAY
        return days >= 0 && days <= 7
      }).length,
      arrived: items.filter(i => i.eta && new Date(i.eta).getTime() < now).length,
      noEta: items.filter(i => !i.eta).length,
    }

    return NextResponse.json({ containers: items, stats })
  } catch (error) {
    console.error('GET /api/freight/containers-global error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
