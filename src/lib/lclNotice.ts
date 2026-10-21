import type { LclShipment } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { parseEmails } from '@/lib/boletin'
import { STATUS_LABEL } from '@/lib/clientContainers'

/**
 * Aviso de llegada de un LCL de cliente: los datos que salen en el correo y en
 * el PDF adjunto. Lleva solo la marca de TP: el agente que nos avisó
 * (`agentName`/`agentReference`) es interno y nunca se le muestra al cliente.
 */

export interface LclNoticeData {
  hblNumber: string
  mblNumber: string | null
  status: string
  date: Date
  clientName: string
  shipperName: string | null
  consigneeName: string | null
  shippingLine: string | null
  vessel: string | null
  voyage: string | null
  portOfLoading: string | null
  portOfDischarge: string | null
  placeOfDelivery: string | null
  departureDate: Date | null
  eta: Date | null
  pieces: number | null
  packageType: string | null
  totalWeight: number | null
  totalCbm: number | null
  containerNumber: string | null
  containerType: string | null
  sealNumber: string | null
  marks: string | null
  description: string | null
  hsCode: string | null
  message: string
}

type ShipmentWithClient = LclShipment & { company?: { name: string } | null }

export async function noticeDataFor(s: ShipmentWithClient, message: string): Promise<LclNoticeData> {
  const user = !s.company && s.userId ? await prisma.user.findUnique({ where: { id: s.userId }, select: { name: true } }) : null
  return {
    hblNumber: s.blNumber,
    mblNumber: s.mblNumber,
    status: STATUS_LABEL[s.status],
    date: new Date(),
    clientName: s.company?.name ?? user?.name ?? '—',
    shipperName: s.shipperName,
    consigneeName: s.consigneeName ?? s.company?.name ?? user?.name ?? null,
    shippingLine: s.shippingLine,
    vessel: s.vessel,
    voyage: s.voyage,
    portOfLoading: s.portOfLoading,
    portOfDischarge: s.portOfDischarge,
    placeOfDelivery: s.placeOfDelivery,
    departureDate: s.departureDate,
    eta: s.eta,
    pieces: s.pieces,
    packageType: s.packageType,
    totalWeight: s.totalWeight,
    totalCbm: s.totalCbm || null,
    containerNumber: s.containerNumber,
    containerType: s.containerType,
    sealNumber: s.sealNumber,
    marks: s.marks,
    description: s.description,
    hsCode: s.hsCode,
    message,
  }
}

/** Correos del cliente del LCL: el usuario, o la empresa + sus usuarios activos. */
export async function clientEmailsFor(s: Pick<LclShipment, 'companyId' | 'userId' | 'itemType'>): Promise<string[]> {
  if (s.itemType === 'user' && s.userId) {
    const u = await prisma.user.findUnique({ where: { id: s.userId }, select: { email: true } })
    return parseEmails(u?.email)
  }
  if (!s.companyId) return []
  const c = await prisma.company.findUnique({
    where: { id: s.companyId },
    select: { email: true, users: { where: { isActive: true }, select: { email: true } } },
  })
  return c ? parseEmails(c.email, ...c.users.map(u => u.email)) : []
}

// ── Formato ──────────────────────────────────────────────────────────────────

const esc = (v: unknown) =>
  String(v ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]!))

// Fechas de zarpe/ETA guardadas a mediodía UTC: se formatean en UTC.
export const noticeDate = (d?: Date | null) =>
  d ? d.toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC' }) : '—'
export const noticeNum = (n?: number | null, dec = 2) =>
  n == null ? '—' : n.toLocaleString('es-PA', { minimumFractionDigits: dec, maximumFractionDigits: dec })

export function noticeSubject(d: Pick<LclNoticeData, 'hblNumber'>) {
  return `Embarque LCL HBL ${d.hblNumber} — AVISO DE LLEGADA CARGA SUELTA / ARRIVAL NOTICE LCL`
}

/** Correo en HTML con tablas (lo que mejor se ve en Gmail/Outlook), estilo aviso de naviera. */
export function noticeEmailHtml(d: LclNoticeData): string {
  const NAVY = '#0A0A0A'
  const head = (t: string) =>
    `<tr><td colspan="4" style="background:${NAVY};color:#fff;font-weight:700;font-size:13px;padding:6px 8px;border-left:4px solid #FACC15;">${t}</td></tr>`
  const lab = (t: string) =>
    `<td style="background:#E5E7EB;color:#111827;font-weight:700;font-size:12px;text-align:right;padding:4px 8px;width:22%;white-space:nowrap;vertical-align:top;">${t}:</td>`
  const val = (v: unknown, span = 1) =>
    `<td${span > 1 ? ` colspan="${span}"` : ''} style="font-size:12px;color:#111827;padding:4px 8px;vertical-align:top;">${v == null || v === '' ? '' : esc(v).replace(/\n/g, '<br>')}</td>`
  const row2 = (a: string, av: unknown, b: string, bv: unknown) => `<tr>${lab(a)}${val(av)}${lab(b)}${val(bv)}</tr>`
  const row1 = (a: string, av: unknown) => `<tr>${lab(a)}${val(av, 3)}</tr>`
  const sp = `<tr><td colspan="4" style="height:4px;"></td></tr>`
  const weight = d.totalWeight != null ? `${noticeNum(d.totalWeight)} Kgs` : ''
  const cbm = d.totalCbm != null ? `${noticeNum(d.totalCbm, 3)} Cbm` : ''
  const vesselVoyage = [d.vessel, d.voyage].filter(Boolean).join(' / ')
  const now = d.date
  const time = now.toLocaleTimeString('es-PA', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Panama' })
  const today = now.toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'America/Panama' })

  return `<!DOCTYPE html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#F8FAFC;font-family:Arial,Helvetica,sans-serif;">
<div style="max-width:700px;margin:0 auto;background:#fff;padding:24px 22px;">
  <table width="100%" cellpadding="0" cellspacing="0"><tr>
    <td style="font-size:20px;font-weight:800;color:${NAVY};letter-spacing:.5px;">TP <span style="color:#CA8A04;">LOGISTICS</span></td>
    <td style="text-align:right;font-size:11px;color:#6B7280;">Aviso de llegada · Arrival notice</td>
  </tr></table>
  <p style="color:${NAVY};font-weight:700;font-size:14px;margin:18px 0 4px;">Embarque LCL HBL ${esc(d.hblNumber)} — AVISO DE LLEGADA CARGA SUELTA / ARRIVAL NOTICE LESS THAN FULL CONTAINER LOAD</p>
  <hr style="border:0;border-top:1px solid #CBD5E1;margin:12px 0;">
  <p style="color:${NAVY};font-size:12px;margin:0 0 16px;">Este correo es para notificarle el estado actual de su embarque marítimo HBL ${esc(d.hblNumber)}.</p>

  <table width="100%" cellpadding="0" cellspacing="2" style="border-collapse:separate;">
    ${head('Estado del embarque')}
    ${row1('Estado', `AVISO DE LLEGADA CARGA SUELTA (LCL) — ${d.status.toUpperCase()}`)}
    ${row2('Ubicación', d.portOfLoading, 'Hora', time)}
    ${row1('Fecha', today)}
    ${row1('Comentarios', d.message)}
    ${head('Detalles del embarque')}
    ${row2('HBL', d.hblNumber, 'MBL', d.mblNumber)}
    ${row2('Shipper', d.shipperName, 'Consignatario', d.consigneeName)}
    ${row2('Naviera', d.shippingLine, 'Buque / Viaje', vesselVoyage)}
    ${row2('Puerto de carga', d.portOfLoading, 'Puerto de descarga', d.portOfDischarge)}
    ${row1('Lugar de entrega', d.placeOfDelivery)}
    ${row2('Zarpe (ETD)', noticeDate(d.departureDate), 'Llegada (ETA)', noticeDate(d.eta))}
    ${head('Detalles de la carga')}
    ${row2('Piezas', d.pieces, 'Tipo de bulto', d.packageType)}
    ${row2('Peso', weight, 'Volumen', cbm)}
    ${row2('Contenedor', [d.containerNumber, d.containerType].filter(Boolean).join(' · '), 'Sello', d.sealNumber)}
    ${d.marks ? row1('Marcas', d.marks) : ''}
    ${row1('Descripción', [d.description, d.hsCode ? `HS: ${d.hsCode}` : null].filter(Boolean).join('\n'))}
    ${sp}
    ${head('Totales del embarque')}
    ${row2('Total piezas', d.pieces, 'Total volumen', cbm)}
    ${row1('Total peso', weight)}
  </table>

  <p style="font-size:12px;color:#374151;margin:18px 0 0;">Adjuntamos el aviso de llegada en PDF.</p>
  <hr style="border:0;border-top:1px solid #CBD5E1;margin:18px 0 10px;">
  <p style="margin:0;font-size:11px;color:#6B7280;">TP Logistics — Panamá | +507 6208-9311 | import@tplogist.com</p>
  <p style="margin:4px 0 0;font-size:11px;color:#6B7280;">Rastree su carga en <a href="https://tplogist.com/trackyourparcel" style="color:#CA8A04;">tplogist.com/trackyourparcel</a></p>
</div>
</body></html>`
}
