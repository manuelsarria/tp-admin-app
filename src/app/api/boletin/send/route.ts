export const runtime = 'nodejs'

import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth-options'
import { sendEmail } from '@/lib/email'
import { EMAIL_RE, loadBoletinContainer, recipientsFor } from '@/lib/boletin'
import { asuntoEmbarque, encabezadosHilo } from '@/lib/hiloEmbarque'

interface SendPayload {
  containerId: string
  /** Fechas corregidas en el diálogo (YYYY-MM-DD); se guardan antes de enviar. */
  etd?: string | null
  eta?: string | null
  /** Correos editados en el diálogo por línea (bookingId → correos). Reemplaza los del cliente. */
  recipients?: Record<string, string[]>
}

interface EmailData {
  kind: 'MBL' | 'DIRECTO' | 'LCL'
  containerNumber: string | null
  mblNumber: string
  vessel: string | null
  etd: string | null
  eta: string | null
  status: string
  bookings: { hblNumber: string; clientName: string; packages: number | null; cbm: number | null; grossWeightKg: number | null; description: string | null }[]
}

const esc = (v: unknown) =>
  String(v ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]!))

function buildEmailHtml(data: EmailData): string {
  const fmtDate = (d?: string | null) => d ? new Date(d).toLocaleDateString('es-ES', { day: '2-digit', month: 'long', year: 'numeric' }) : '—'

  const statusLabel: Record<string, string> = {
    OPEN: 'Abierto', LOADING: 'Cargando', CLOSED: 'Cerrado',
    IN_TRANSIT: 'En Tránsito', ARRIVED: 'Llegado', COMPLETED: 'Completado',
    BOOKED: 'Reservado', LOADED: 'Cargado en origen', CUSTOMS: 'En Aduana', RELEASED: 'Liberado', DELIVERED: 'Entregado',
  }

  const statusColor: Record<string, string> = {
    OPEN: '#3B82F6', LOADING: '#F59E0B', CLOSED: '#6B7280',
    IN_TRANSIT: '#0066CC', ARRIVED: '#10B981', COMPLETED: '#059669',
    BOOKED: '#64748B', LOADED: '#8B5CF6', CUSTOMS: '#F97316', RELEASED: '#10B981', DELIVERED: '#059669',
  }

  const bookingRows = data.bookings.map(b => `
    <tr>
      <td style="padding:10px 14px;border-bottom:1px solid #F1F5F9;font-weight:600;color:#CA8A04;font-family:monospace;">${esc(b.hblNumber)}</td>
      <td style="padding:10px 14px;border-bottom:1px solid #F1F5F9;">${esc(b.clientName)}</td>
      <td style="padding:10px 14px;border-bottom:1px solid #F1F5F9;text-align:center;">${b.packages ?? '—'}</td>
      <td style="padding:10px 14px;border-bottom:1px solid #F1F5F9;text-align:center;">${b.cbm != null ? b.cbm.toFixed(3) : '—'}</td>
      <td style="padding:10px 14px;border-bottom:1px solid #F1F5F9;text-align:center;">${b.grossWeightKg != null ? Math.round(b.grossWeightKg).toLocaleString('es-PA') : '—'}</td>
      <td style="padding:10px 14px;border-bottom:1px solid #F1F5F9;">${esc(b.description || '—')}</td>
    </tr>
  `).join('')

  return `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#F8FAFC;font-family:Arial,Helvetica,sans-serif;">
  <div style="max-width:680px;margin:0 auto;background:#fff;">
    <!-- Header -->
    <div style="background:#0A0A0A;border-bottom:4px solid #FACC15;padding:32px 40px;text-align:center;">
      <h1 style="color:#FACC15;margin:0;font-size:22px;font-weight:800;letter-spacing:0.5px;">TP LOGISTICS</h1>
      <p style="color:rgba(255,255,255,0.8);margin:8px 0 0;font-size:14px;">Actualización Semanal de Contenedor</p>
    </div>

    <div style="padding:32px 40px;">
      <!-- Container Info -->
      <div style="background:#F8FAFC;border-radius:12px;padding:24px;margin-bottom:28px;border:1px solid #E5E7EB;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px;">
          <h2 style="margin:0;font-size:18px;color:#0F172A;">Contenedor ${esc(data.containerNumber || data.mblNumber)}</h2>
          <span style="background:${statusColor[data.status] || '#6B7280'};color:#fff;padding:6px 16px;border-radius:100px;font-size:12px;font-weight:700;">
            ${statusLabel[data.status] || data.status}
          </span>
        </div>
        <table style="width:100%;font-size:14px;color:#475569;">
          <tr>
            <td style="padding:6px 0;"><strong>${data.kind === 'DIRECTO' ? 'BL' : data.kind === 'LCL' ? 'HBL' : 'MBL'}:</strong> ${esc(data.mblNumber)}</td>
            <td style="padding:6px 0;"><strong>Buque:</strong> ${esc(data.vessel || '—')}</td>
          </tr>
          <tr>
            <td style="padding:6px 0;"><strong>Zarpe (ETD):</strong> ${fmtDate(data.etd)}</td>
            <td style="padding:6px 0;"><strong>Llegada (ETA):</strong> ${fmtDate(data.eta)}</td>
          </tr>
        </table>
      </div>

      <!-- Bookings Table -->
      <h3 style="margin:0 0 12px;font-size:15px;color:#0F172A;">Detalle de Carga</h3>
      <table style="width:100%;border-collapse:collapse;font-size:13px;color:#334155;">
        <thead>
          <tr style="background:#F1F5F9;">
            <th style="padding:10px 14px;text-align:left;font-weight:700;font-size:12px;color:#6B7280;">HBL</th>
            <th style="padding:10px 14px;text-align:left;font-weight:700;font-size:12px;color:#6B7280;">Cliente</th>
            <th style="padding:10px 14px;text-align:center;font-weight:700;font-size:12px;color:#6B7280;">Bultos</th>
            <th style="padding:10px 14px;text-align:center;font-weight:700;font-size:12px;color:#6B7280;">CBM</th>
            <th style="padding:10px 14px;text-align:center;font-weight:700;font-size:12px;color:#6B7280;">Peso (kg)</th>
            <th style="padding:10px 14px;text-align:left;font-weight:700;font-size:12px;color:#6B7280;">Descripción</th>
          </tr>
        </thead>
        <tbody>${bookingRows}</tbody>
      </table>

      <!-- Tracking Link -->
      <div style="text-align:center;margin-top:32px;">
        <a href="https://tplogist.com/trackyourparcel" style="background:#FACC15;color:#0A0A0A;padding:14px 36px;border-radius:8px;text-decoration:none;font-weight:700;font-size:14px;display:inline-block;">
          Rastrea tu Paquete
        </a>
      </div>
    </div>

    <!-- Footer -->
    <div style="background:#F8FAFC;padding:24px 40px;text-align:center;border-top:1px solid #E5E7EB;">
      <p style="margin:0;font-size:12px;color:#9CA3AF;">TP Logistics — Panamá | +507 6208-9311</p>
      <p style="margin:4px 0 0;font-size:11px;color:#CBD5E1;">Este es un boletín informativo semanal sobre el estado de tu carga.</p>
    </div>
  </div>
</body>
</html>`
}

export async function POST(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions)
    if (!session || !['ADMIN', 'WORKER'].includes(session.user.role)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const payload: SendPayload = await request.json()
    if (!payload.containerId) {
      return NextResponse.json({ error: 'containerId requerido' }, { status: 400 })
    }

    let container = await loadBoletinContainer(payload.containerId)
    if (!container) return NextResponse.json({ error: 'Contenedor no encontrado' }, { status: 404 })

    // Guardar las fechas corregidas en el diálogo antes de armar el correo.
    const toDate = (v?: string | null) => (v ? new Date(`${v.slice(0, 10)}T12:00:00Z`) : null)
    const etdIn = payload.etd !== undefined ? toDate(payload.etd) : undefined
    const etaIn = payload.eta !== undefined ? toDate(payload.eta) : undefined
    if (etdIn !== undefined || etaIn !== undefined) {
      if (container.kind === 'MBL') {
        await prisma.lclContainer.update({
          where: { id: container.id },
          data: { ...(etdIn !== undefined && { etd: etdIn }), ...(etaIn !== undefined && { eta: etaIn }) },
        })
      } else if (container.kind === 'LCL') {
        await prisma.lclShipment.update({
          where: { id: container.id },
          data: { ...(etdIn && { departureDate: etdIn }), ...(etaIn && { eta: etaIn }) },
        })
      } else {
        // En los directos la salida (departureDate) y la ETA son obligatorias.
        await prisma.containerShipment.update({
          where: { id: container.id },
          data: { ...(etdIn && { departureDate: etdIn }), ...(etaIn && { eta: etaIn }) },
        })
      }
      container = (await loadBoletinContainer(payload.containerId)) ?? container
    }

    // Correos ajustados en el diálogo: solo para líneas de este contenedor y
    // solo direcciones válidas. Cada correo sigue recibiendo SOLO sus líneas.
    if (payload.recipients && typeof payload.recipients === 'object') {
      const edited = payload.recipients
      const bad: string[] = []
      container = {
        ...container,
        bookings: container.bookings.map(b => {
          const list = edited[b.id]
          if (!Array.isArray(list)) return b
          const emails = Array.from(new Set(list.map(e => String(e).trim().toLowerCase()).filter(Boolean)))
          bad.push(...emails.filter(e => !EMAIL_RE.test(e)))
          const ok = emails.filter(e => EMAIL_RE.test(e)).slice(0, 10)
          return { ...b, clientEmails: ok, clientEmail: ok[0] ?? null }
        }),
      }
      if (bad.length) return NextResponse.json({ error: `Correo inválido: ${bad.join(', ')}` }, { status: 400 })
    }

    // Los destinatarios salen del servidor, y cada uno recibe SOLO sus líneas.
    const recipients = recipientsFor(container)
    if (!recipients.length) {
      return NextResponse.json({ error: 'Ningún cliente de este contenedor tiene correo' }, { status: 400 })
    }

    // Mismo hilo que el agente: un embarque, una conversación
    const kindHilo = container.kind === 'DIRECTO' ? 'CONTENEDOR' : container.kind === 'LCL' ? 'LCL' : 'HBL'
    const subject = asuntoEmbarque({ contenedor: container.containerNumber, numero: container.mblNumber, kind: kindHilo })
    const hilo = encabezadosHilo(kindHilo, container.id)
    const results: { email: string; success: boolean; error?: string }[] = []

    for (const r of recipients) {
      try {
        const html = buildEmailHtml({
          kind: container.kind,
          containerNumber: container.containerNumber,
          mblNumber: container.mblNumber,
          vessel: container.vessel,
          etd: container.etd ? container.etd.toISOString() : null,
          eta: container.eta ? container.eta.toISOString() : null,
          status: container.status,
          bookings: r.lines,
        })
        await sendEmail(r.email, subject, html, { headers: hilo })
        await prisma.boletinEnvio.create({
          data: {
            lclContainerId: container.id,
            containerNumber: container.containerNumber,
            mblNumber: container.mblNumber,
            clienteNombre: r.name,
            clienteEmail: r.email,
            enviadoPor: session.user.name || session.user.email || 'Admin',
          },
        })
        results.push({ email: r.email, success: true })
      } catch (err: any) {
        results.push({ email: r.email, success: false, error: err.message })
      }
    }

    return NextResponse.json({ results })
  } catch (error) {
    console.error('POST /api/boletin/send error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
