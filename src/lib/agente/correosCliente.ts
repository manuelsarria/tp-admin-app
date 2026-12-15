import { avance, type Embarque } from '@/lib/embarques'
import {
  TP_AMARILLO, TP_AMARILLO_OSCURO, TP_TINTA, TP_GRIS, TP_LINEA, TP_FONDO, TP_TELEFONO, TP_WHATSAPP, TP_TEL_URL,
  TP_CORREO_OPERACIONES, esc, logoUrl,
} from '@/lib/marcaTp'

/**
 * Correos al cliente del agente logístico: pre-aviso de llegada y boletín
 * semanal. Plantilla fija con datos del sistema (la IA no escribe aquí).
 * HTML de correo: tablas y estilos en línea (Outlook no entiende flex ni grid).
 * Logo de TP (letras negras) sobre encabezado blanco con franja amarilla.
 */

const fecha = (d: Date | null) =>
  d ? d.toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC' }) : 'Por confirmar'

function saludo() {
  const h = Number(new Date().toLocaleString('en-US', { hour: 'numeric', hour12: false, timeZone: 'America/Panama' }))
  return h < 12 ? 'Buenos días' : h < 19 ? 'Buenas tardes' : 'Buenas noches'
}

const ETAPA_LABEL: Record<string, string> = {
  RESERVADO: 'Reservado en origen', EN_TRANSITO: 'En tránsito', ARRIBADO: 'Arribó a Panamá',
  ADUANA: 'En aduana', LIBERADO: 'Liberado', ENTREGADO: 'Entregado',
}

function encabezado(etiqueta: string) {
  return `
  <tr><td style="background:#ffffff;padding:18px 32px;border-bottom:1px solid ${TP_LINEA};">
    <table role="presentation" width="100%"><tr>
      <td><img src="${logoUrl()}" alt="TP Logistics" width="150" style="display:block;width:150px;height:auto;border:0;"></td>
      <td align="right" style="color:${TP_GRIS};font-size:12px;letter-spacing:1px;text-transform:uppercase;font-weight:600;">${esc(etiqueta)}</td>
    </tr></table>
  </td></tr>
  <tr><td style="height:5px;background:${TP_AMARILLO};font-size:0;line-height:0;">&nbsp;</td></tr>`
}

function ruta(e: Embarque) {
  const pct = avance(e)
  return `
  <tr><td style="padding:28px 32px 8px;">
    <table role="presentation" width="100%"><tr>
      <td valign="top" style="width:50%;">
        <p style="margin:0;font-size:12px;color:${TP_GRIS};text-transform:uppercase;">Puerto de embarque</p>
        <p style="margin:4px 0;font-size:17px;font-weight:700;color:${TP_TINTA};">${esc(e.origen || '—')}</p>
        <p style="margin:0;font-size:13px;color:#57534E;">Salida: ${fecha(e.etd)}</p>
      </td>
      <td valign="top" align="right" style="width:50%;">
        <p style="margin:0;font-size:12px;color:${TP_GRIS};text-transform:uppercase;">Puerto de destino</p>
        <p style="margin:4px 0;font-size:17px;font-weight:700;color:${TP_TINTA};">${esc(e.destino || 'Panamá')}</p>
        <p style="margin:0;font-size:13px;color:#57534E;">ETA: ${fecha(e.eta)}</p>
      </td>
    </tr></table>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:18px;background:#F5F5F4;border-radius:8px;"><tr>
      <td style="width:${pct}%;background:${TP_AMARILLO};height:12px;border-radius:8px;font-size:0;line-height:0;">&nbsp;</td>
      <td style="font-size:0;line-height:0;">&nbsp;</td>
    </tr></table>
    <p style="margin:6px 0 0;font-size:12px;color:${TP_GRIS};text-align:center;">${pct}% del recorrido</p>
  </td></tr>`
}

function datos(e: Embarque) {
  const fila = (label: string, valor: string | null | undefined) =>
    valor ? `<tr><td style="padding:4px 0;color:${TP_GRIS};font-size:14px;width:150px;">${label}</td><td style="padding:4px 0;color:${TP_TINTA};font-size:14px;font-weight:600;">${esc(valor)}</td></tr>` : ''
  return `
    <table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px 0 16px;">
      ${fila('ETA', fecha(e.eta))}
      ${fila('Puerto', e.destino || 'Panamá')}
      ${fila(e.kind === 'CONTENEDOR' ? 'BL' : 'HBL', e.numero)}
      ${fila('Contenedor', [e.contenedor, e.tipoContenedor].filter(Boolean).join(' · ') || null)}
      ${fila('Buque / viaje', [e.buque, e.viaje].filter(Boolean).join(' · ') || null)}
      ${fila('Bultos', e.bultos != null ? String(e.bultos) : null)}
      ${fila('Peso', e.pesoKg != null ? `${Math.round(e.pesoKg).toLocaleString('es-PA')} kg` : null)}
      ${fila('Volumen', e.cbm != null ? `${e.cbm.toFixed(2)} CBM` : null)}
    </table>`
}

function pie(trackingUrl: string) {
  return `
  <tr><td align="center" style="padding:24px 32px 32px;">
    <a href="${esc(trackingUrl)}" style="background:${TP_TINTA};color:${TP_AMARILLO};padding:14px 40px;border-radius:999px;text-decoration:none;font-weight:700;font-size:15px;display:inline-block;">VER TRAZABILIDAD</a>
  </td></tr>
  <tr><td style="background:#F5F5F4;padding:16px 32px;" align="center">
    <p style="margin:0;font-size:17px;font-weight:700;color:${TP_TINTA};">Contáctenos si requiere más información</p>
  </td></tr>
  <tr><td align="center" style="padding:20px 32px;">
    <a href="${TP_WHATSAPP}" style="background:${TP_AMARILLO};color:${TP_TINTA};padding:12px 30px;border-radius:999px;text-decoration:none;font-weight:700;font-size:14px;display:inline-block;margin:4px;">WHATSAPP</a>
    <a href="${TP_TEL_URL}" style="background:${TP_AMARILLO};color:${TP_TINTA};padding:12px 30px;border-radius:999px;text-decoration:none;font-weight:700;font-size:14px;display:inline-block;margin:4px;">LLAMARNOS</a>
  </td></tr>
  <tr><td style="background:${TP_FONDO};padding:16px 32px;border-top:1px solid ${TP_LINEA};" align="center">
    <p style="margin:0;font-size:12px;color:#A8A29E;">TP Logistics — Panamá | ${TP_TELEFONO} | ${TP_CORREO_OPERACIONES}</p>
  </td></tr>`
}

function marco(contenido: string) {
  return `<!DOCTYPE html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#F5F5F4;font-family:Segoe UI,Roboto,Helvetica,Arial,sans-serif;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F5F5F4;padding:24px 0;"><tr><td align="center">
<table role="presentation" width="640" cellpadding="0" cellspacing="0" style="max-width:640px;width:100%;background:#ffffff;border-radius:12px;overflow:hidden;">
${contenido}
</table>
</td></tr></table>
</body></html>`
}

/** Pre-aviso de llegada: ~5 días antes del ETA, solo a lo que ya navega. */
export function buildPreavisoHtml(e: Embarque, trackingUrl: string): string {
  return marco(`
  ${encabezado('Aviso de embarque')}
  ${ruta(e)}
  <tr><td align="center" style="padding:24px 32px 4px;">
    <h1 style="margin:0;font-size:26px;color:${TP_TINTA};letter-spacing:0.5px;">¡PRE-AVISO DE LLEGADA!</h1>
  </td></tr>
  <tr><td style="padding:16px 40px 8px;color:#292524;font-size:15px;line-height:1.6;">
    <p style="margin:0 0 12px;"><strong>Información de llegada de su embarque</strong></p>
    <p style="margin:0 0 12px;">${saludo()}, estimados ${esc(e.cliente)}:</p>
    <p style="margin:0 0 12px;">Esperamos que se encuentren muy bien. Le compartimos la información del arribo de su embarque:</p>
    ${datos(e)}
    <p style="margin:0 0 12px;">Para agilizar la liberación, le agradecemos tener lista la documentación de su carga. Una vez su carga arribe a Panamá, se lo estaremos confirmando por esta vía.</p>
    <p style="margin:0;">¡Gracias por confiar en TP Logistics!</p>
  </td></tr>
  ${pie(trackingUrl)}`)
}

/** Boletín semanal: estado de un embarque que ya zarpó (en tránsito). */
export function buildBoletinHtml(e: Embarque, trackingUrl: string): string {
  return marco(`
  ${encabezado('Boletín semanal')}
  ${ruta(e)}
  <tr><td align="center" style="padding:24px 32px 4px;">
    <h1 style="margin:0;font-size:24px;color:${TP_TINTA};">Estado de su embarque</h1>
    <p style="margin:10px 0 0;"><span style="background:${TP_AMARILLO};color:${TP_TINTA};padding:6px 16px;border-radius:999px;font-size:12px;font-weight:700;">${esc(ETAPA_LABEL[e.etapa] ?? e.etapa)}</span></p>
  </td></tr>
  <tr><td style="padding:16px 40px 8px;color:#292524;font-size:15px;line-height:1.6;">
    <p style="margin:0 0 12px;">${saludo()}, estimados ${esc(e.cliente)}:</p>
    <p style="margin:0 0 12px;">Le compartimos la actualización semanal de su embarque, que se encuentra navegando hacia Panamá:</p>
    ${datos(e)}
    ${e.descripcion ? `<p style="margin:0 0 12px;color:#57534E;font-size:14px;"><strong style="color:${TP_AMARILLO_OSCURO};">Mercancía:</strong> ${esc(e.descripcion)}</p>` : ''}
    <p style="margin:0;">Le seguiremos informando hasta su llegada. ¡Gracias por confiar en TP Logistics!</p>
  </td></tr>
  ${pie(trackingUrl)}`)
}
