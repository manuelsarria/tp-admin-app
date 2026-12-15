import { prisma } from '@/lib/prisma'
import { sendEmail } from '@/lib/email'
import { asuntoEmbarque } from '@/lib/hiloEmbarque'
import { rastreoUrl } from '@/lib/rastreoToken'
import { appUrl, correosEquipo, esc } from '@/lib/marcaTp'
import { ESTADOS_NAVEGANDO, embarquesActivos, type LineaAgente } from '@/lib/agente/embarquesActivos'
import { buildBoletinHtml, buildPreavisoHtml } from '@/lib/agente/correosCliente'
import { analizarEmbarques, type EmbarqueParaAnalisis } from '@/lib/agente/analisis'
import type { Embarque } from '@/lib/embarques'

/**
 * Agente logístico de TP. Solo Contenedores de Clientes y LCL de Clientes
 * (los HBL/MBL de nuestros consolidados no). Corre todos los días a las 8:00
 * (Panamá) desde el cron del servidor:
 *  - Pre-aviso de llegada: a cada embarque en tránsito que llega en 5 días o
 *    menos le prepara el correo al cliente (uno por embarque).
 *  - Lunes: prepara el boletín semanal de cada embarque que ya zarpó
 *    (LOADED / IN_TRANSIT). Reservados, arribados, en aduana, liberados o
 *    entregados no reciben boletín.
 *  - Revisa todo con Claude y manda al equipo el resumen y lo que hay que
 *    atender. La IA solo escribe notas internas; lo que recibe el cliente es
 *    plantilla fija con datos del sistema.
 *
 * Sin ETA, o con la ETA vencida y sin marcar como arribado: nunca correo al
 * cliente, solo aviso al equipo.
 *
 * Nada llega al cliente sin aprobación: los correos quedan PENDIENTE en
 * /dashboard/agente hasta que alguien los envía.
 */

export const DIAS_PREAVISO = 5

const diaPanama = (d: Date) => d.toLocaleDateString('en-CA', { timeZone: 'America/Panama' })
// ETD/ETA se guardan a mediodía o medianoche UTC y la app las muestra en UTC:
// su día es el día UTC (en hora de Panamá la medianoche UTC caería un día antes).
const diaFecha = (d: Date) => d.toISOString().slice(0, 10)
const esLunesEnPanama = () => new Date().toLocaleDateString('en-US', { weekday: 'long', timeZone: 'America/Panama' }) === 'Monday'

function diasHasta(d: Date | null): number | null {
  if (!d) return null
  const a = new Date(`${diaPanama(new Date())}T00:00:00Z`).getTime()
  const b = new Date(`${diaFecha(d)}T00:00:00Z`).getTime()
  return Math.round((b - a) / 86400000)
}

/** Semana ISO (2026-W51): la clave del boletín, uno por semana. */
function semanaIso(d = new Date()) {
  const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()))
  const dia = t.getUTCDay() || 7
  t.setUTCDate(t.getUTCDate() + 4 - dia)
  const inicio = new Date(Date.UTC(t.getUTCFullYear(), 0, 1))
  const n = Math.ceil(((t.getTime() - inicio.getTime()) / 86400000 + 1) / 7)
  return `${t.getUTCFullYear()}-W${String(n).padStart(2, '0')}`
}

const navegando = (l: LineaAgente) => (ESTADOS_NAVEGANDO as readonly string[]).includes(l.status)

/** Hallazgos que no necesitan IA: datos que faltan o fechas vencidas. */
function hallazgosFijos(l: LineaAgente): string[] {
  const e = l.embarque
  const d = diasHasta(e.eta)
  const h: string[] = []
  if (!l.emails.length) h.push('Sin correo del cliente: no se le puede enviar nada.')
  if (!e.eta) h.push('Sin ETA.')
  else if (d != null && d < 0) h.push(`La ETA venció hace ${-d} día(s) y no está marcado como arribado.`)
  if (e.etapa === 'RESERVADO' && e.etd && (diasHasta(e.etd) ?? 0) < -2) h.push('El zarpe ya pasó y sigue como reservado.')
  return h
}

async function crearCorreo(data: {
  tipo: 'PREAVISO' | 'BOLETIN'; clave: string; e: Embarque; contenedorId?: string
  destinatarios: string[]; asunto: string; html: string; nota: string | null; ejecucionId: string
}) {
  const existe = await prisma.agenteCorreo.findUnique({ where: { clave: data.clave }, select: { id: true } })
  if (existe) return false
  await prisma.agenteCorreo.create({
    data: {
      tipo: data.tipo, clave: data.clave,
      embarqueKind: data.e.kind, embarqueId: data.e.id, contenedorId: data.contenedorId ?? null,
      numero: data.e.numero, cliente: data.e.cliente,
      destinatarios: data.destinatarios, asunto: data.asunto, html: data.html,
      notaAgente: data.nota, eta: data.e.eta, ejecucionId: data.ejecucionId,
    },
  })
  return true
}

export interface RunAgenteOpts {
  origen: 'CRON' | 'MANUAL'
  /** Prepara el boletín aunque no sea lunes. */
  forzarBoletin?: boolean
  /** No manda el resumen al equipo (corridas manuales). */
  sinResumen?: boolean
}

export async function runAgente(opts: RunAgenteOpts) {
  const ejec = await prisma.agenteEjecucion.create({ data: { origen: opts.origen } })
  try {
    const lineas = await embarquesActivos()
    const ref = (l: LineaAgente) => `${l.embarque.kind}:${l.embarque.numero}`

    // 1. Revisión: hallazgos fijos + análisis de la IA
    const fijos = new Map(lineas.map(l => [ref(l), hallazgosFijos(l)]))
    let resumen = ''
    let costoUsd = 0
    const notasIa = new Map<string, string>()
    let errorIa: string | null = null
    if (lineas.length) {
      try {
        const entrada: EmbarqueParaAnalisis[] = lineas.map(l => ({
          ref: ref(l),
          numero: l.embarque.numero,
          cliente: l.embarque.cliente,
          etapa: l.embarque.etapa,
          origen: l.embarque.origen,
          destino: l.embarque.destino,
          etd: l.embarque.etd ? diaFecha(l.embarque.etd) : null,
          eta: l.embarque.eta ? diaFecha(l.embarque.eta) : null,
          diasParaEta: diasHasta(l.embarque.eta),
          tieneCorreo: l.emails.length > 0,
          ultimoBoletinHaceDias: l.diasDesdeUltimoBoletin,
        }))
        const r = await analizarEmbarques(diaPanama(new Date()), entrada)
        resumen = r.resumen
        costoUsd = r.costoUsd
        for (const n of r.notas) notasIa.set(n.ref, n.nota)
      } catch (err: any) {
        // Sin IA el agente sigue: los correos y los hallazgos fijos no dependen de ella
        errorIa = err?.message || String(err)
        console.error('[agente] análisis IA falló:', errorIa)
      }
    }
    // La IA recibe los mismos datos que las reglas fijas; las reglas solo
    // quedan si la IA no dijo nada de ese embarque.
    const notaDe = (l: LineaAgente) => {
      const ia = notasIa.get(ref(l))
      if (ia) return ia
      const f = fijos.get(ref(l)) ?? []
      return f.length ? f.join(' ') : null
    }
    // Al cliente solo se le escribe con fechas creíbles: sin ETA, o con la ETA
    // ya pasada y sin marcar como arribado, parecería que no sabemos dónde
    // está su carga. Esos van solo al equipo para que actualice las fechas.
    const fechasAlDia = (l: LineaAgente) => {
      const d = diasHasta(l.embarque.eta)
      return d != null && d >= 0
    }

    // 2. Pre-avisos: en tránsito y llega en 5 días o menos
    let preavisos = 0
    for (const l of lineas) {
      const e = l.embarque
      const d = diasHasta(e.eta)
      if (d == null || d < 0 || d > DIAS_PREAVISO) continue
      if (!navegando(l)) continue // reservado con ETA cercana = dato viejo: va al equipo, no al cliente
      const ok = await crearCorreo({
        tipo: 'PREAVISO', clave: `PREAVISO:${e.kind}:${e.id}`, e,
        destinatarios: l.emails, asunto: asuntoEmbarque(e),
        html: buildPreavisoHtml(e, rastreoUrl(e.kind, e.id)),
        nota: notaDe(l), ejecucionId: ejec.id,
      })
      if (ok) preavisos++
    }

    // 3. Boletín de los lunes: uno por embarque y destinatario, solo lo que navega
    let boletines = 0
    if (opts.forzarBoletin || esLunesEnPanama()) {
      const semana = semanaIso()
      for (const l of lineas) {
        if (!navegando(l) || !fechasAlDia(l)) continue
        const e = l.embarque
        const html = buildBoletinHtml(e, rastreoUrl(e.kind, e.id))
        const nota = notaDe(l)
        // Sin correo del cliente: un solo borrador para que el equipo lo complete
        const destinos = l.emails.length ? l.emails.map(x => [x]) : [[]]
        for (const para of destinos) {
          const ok = await crearCorreo({
            tipo: 'BOLETIN', clave: `BOLETIN:${e.id}:${semana}:${para[0] ?? 'sin-correo'}`, e, contenedorId: e.id,
            destinatarios: para, asunto: asuntoEmbarque(e), html, nota, ejecucionId: ejec.id,
          })
          if (ok) boletines++
        }
      }
    }

    // 4. Hallazgos para el equipo
    const hallazgos = lineas
      .map(l => ({ ref: ref(l), cliente: l.embarque.cliente, eta: l.embarque.eta ? diaFecha(l.embarque.eta) : null, nota: notaDe(l) }))
      .filter(h => h.nota)

    await prisma.agenteEjecucion.update({
      where: { id: ejec.id },
      data: {
        terminadoAt: new Date(), embarques: lineas.length, preavisos, boletines,
        resumen: resumen || null, hallazgos, costoUsd, error: errorIa,
      },
    })

    const pendientes = await prisma.agenteCorreo.count({ where: { estado: 'PENDIENTE' } })
    if (!opts.sinResumen && (preavisos + boletines > 0 || hallazgos.length > 0)) {
      await sendEmail(correosEquipo(), `Agente logístico — ${pendientes} correo(s) por aprobar · ${diaPanama(new Date())}`,
        resumenHtml({ resumen, errorIa, embarques: lineas.length, preavisos, boletines, pendientes, hallazgos }))
        .catch(err => console.error('[agente] resumen al equipo falló:', err))
    }

    return { ejecucionId: ejec.id, embarques: lineas.length, preavisos, boletines, hallazgos: hallazgos.length, costoUsd, errorIa }
  } catch (err: any) {
    await prisma.agenteEjecucion.update({
      where: { id: ejec.id },
      data: { terminadoAt: new Date(), error: err?.message || String(err) },
    })
    throw err
  }
}

/** Resumen diario para el equipo (correo interno, no va al cliente). */
export function resumenHtml(d: {
  resumen: string; errorIa: string | null; embarques: number; preavisos: number; boletines: number; pendientes: number
  hallazgos: { ref: string; cliente: string; eta: string | null; nota: string | null }[]
}) {
  const filas = d.hallazgos.map(h => `
    <tr>
      <td style="padding:8px 10px;border-bottom:1px solid #F5F5F4;font-family:monospace;font-size:12px;">${esc(h.ref.split(':').slice(1).join(':'))}</td>
      <td style="padding:8px 10px;border-bottom:1px solid #F5F5F4;font-size:13px;">${esc(h.cliente)}</td>
      <td style="padding:8px 10px;border-bottom:1px solid #F5F5F4;font-size:13px;white-space:nowrap;">${esc(h.eta ?? '—')}</td>
      <td style="padding:8px 10px;border-bottom:1px solid #F5F5F4;font-size:13px;">${esc(h.nota)}</td>
    </tr>`).join('')
  return `<!DOCTYPE html><html><body style="margin:0;background:#F5F5F4;font-family:Segoe UI,Roboto,Arial,sans-serif;">
<div style="max-width:760px;margin:20px auto;background:#fff;border-radius:12px;overflow:hidden;">
  <div style="background:#0A0A0A;padding:20px 28px;color:#fff;border-bottom:5px solid #FACC15;">
    <p style="margin:0;font-size:12px;color:#FACC15;text-transform:uppercase;letter-spacing:1px;">Agente logístico TP</p>
    <h1 style="margin:4px 0 0;font-size:20px;">${d.pendientes} correo(s) esperan su aprobación</h1>
  </div>
  <div style="padding:24px 28px;color:#292524;font-size:14px;line-height:1.6;">
    <p style="margin:0 0 6px;">Revisé <strong>${d.embarques}</strong> embarque(s) activo(s). Hoy preparé <strong>${d.preavisos}</strong> pre-aviso(s) de llegada y <strong>${d.boletines}</strong> boletín(es).</p>
    ${d.resumen ? `<div style="background:#FEF3C7;border-left:4px solid #FACC15;padding:12px 16px;margin:16px 0;white-space:pre-line;">${esc(d.resumen)}</div>` : ''}
    ${d.errorIa ? `<p style="color:#B91C1C;font-size:13px;">El análisis con IA falló hoy (${esc(d.errorIa)}). Los correos se prepararon igual.</p>` : ''}
    <p style="text-align:center;margin:20px 0;">
      <a href="${appUrl()}/dashboard/agente" style="background:#FACC15;color:#0A0A0A;padding:12px 30px;border-radius:8px;text-decoration:none;font-weight:700;">Revisar y aprobar</a>
    </p>
    ${filas ? `<h3 style="margin:20px 0 8px;font-size:15px;color:#0A0A0A;">Qué atender</h3>
    <table style="width:100%;border-collapse:collapse;"><thead><tr style="background:#F5F5F4;">
      <th style="padding:8px 10px;text-align:left;font-size:12px;color:#78716C;">BL / HBL</th>
      <th style="padding:8px 10px;text-align:left;font-size:12px;color:#78716C;">Cliente</th>
      <th style="padding:8px 10px;text-align:left;font-size:12px;color:#78716C;">ETA</th>
      <th style="padding:8px 10px;text-align:left;font-size:12px;color:#78716C;">Acción</th>
    </tr></thead><tbody>${filas}</tbody></table>` : ''}
  </div>
</div></body></html>`
}
