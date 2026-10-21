import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth-options'
import { prisma } from '@/lib/prisma'
import { isStaffRole } from '@/lib/clientContainers'

export const dynamic = 'force-dynamic'

const day = (d?: Date | null) => (d ? d.toISOString().slice(0, 10) : '')

// GET /api/lcl-clientes/from-booking?bookingId= — datos de nuestro HBL (y su MBL)
// para precargar un LCL de cliente cuando la carga sale de la bodega de TP.
export async function GET(request: NextRequest) {
  const session = await getServerSession(authOptions)
  if (!session?.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!isStaffRole(session.user.role)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const id = request.nextUrl.searchParams.get('bookingId')
  if (!id) return NextResponse.json({ error: 'Falta bookingId' }, { status: 400 })
  const b = await prisma.lclBooking.findUnique({ where: { id }, include: { lclContainer: true, cargoItems: { orderBy: { position: 'asc' } } } })
  if (!b) return NextResponse.json({ error: 'HBL no encontrado' }, { status: 404 })

  const existing = await prisma.lclShipment.findUnique({ where: { lclBookingId: b.id }, select: { id: true } })
  const m = b.lclContainer
  const items = b.cargoItems
  const description = items.length ? items.map(i => i.description).join('\n') : b.description
  const hs = items.length ? Array.from(new Set(items.map(i => i.hsCode).filter(Boolean))).join(', ') : b.hsCode

  return NextResponse.json({
    existingId: existing?.id ?? null,
    clientKey: b.clientId ? `${b.clientType === 'user' ? 'u' : 'c'}:${b.clientId}` : '',
    clientName: b.clientName,
    clientEmail: b.clientEmail,
    form: {
      blNumber: b.hblNumber,
      source: 'TP',
      lclBookingId: b.id,
      mblNumber: m?.mblNumber ?? '',
      containerNumber: m?.containerNumber ?? '',
      containerType: m?.containerType ?? '',
      sealNumber: m?.seal ?? '',
      vessel: m?.vessel ?? b.vessel ?? '',
      voyage: m?.voyage ?? b.voyage ?? '',
      portOfLoading: m?.portOfLoading ?? b.portOfLoading ?? '',
      portOfDischarge: m?.portOfDischarge ?? b.portOfDischarge ?? '',
      placeOfDelivery: b.placeOfDelivery ?? '',
      shipperName: b.shipperName ?? '',
      consigneeName: b.clientName ?? '',
      pieces: b.packages != null ? String(b.packages) : '',
      packageType: b.packageType ?? '',
      totalWeight: b.grossWeightKg != null ? String(b.grossWeightKg) : '',
      totalCbm: b.cbm != null ? String(b.cbm) : '',
      marks: b.marks ?? '',
      description: description ?? '',
      hsCode: hs ?? '',
      departureDate: day(m?.etd ?? b.blDate),
      eta: day(m?.eta),
    },
  })
}
