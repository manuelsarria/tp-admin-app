/**
 * Marca de TP Logistics para correos al cliente y la página pública de
 * trazabilidad (los colores son los de ThemeProvider / globals.css).
 *
 * El logo tiene letras negras: va siempre sobre encabezado BLANCO. La ruta es
 * sensible a mayúsculas en el servidor (Linux): `/images/TP-Logo.png` existe,
 * `/images/tp-logo.png` da 404.
 */

export const TP_AMARILLO = '#FACC15'
export const TP_AMARILLO_OSCURO = '#CA8A04'
export const TP_TINTA = '#0A0A0A'
export const TP_GRIS = '#78716C'
export const TP_LINEA = '#E7E5E4'
export const TP_FONDO = '#FAFAF9'

export const TP_TELEFONO = '+507 6208-9311'
export const TP_WHATSAPP = 'https://wa.me/50762089311'
export const TP_TEL_URL = 'tel:+50762089311'
export const TP_CORREO_OPERACIONES = 'import@tplogist.com'

export const appUrl = () => (process.env.NEXTAUTH_URL || 'https://app.tplogist.com').replace(/\/+$/, '')
export const LOGO_PATH = '/images/TP-Logo.png'
export const logoUrl = () => `${appUrl()}${LOGO_PATH}`

/**
 * Buzón de operaciones de TP: recibe el resumen diario del agente y es el
 * reply-to de los correos al cliente. Configurable con AGENTE_EQUIPO_EMAILS
 * (separados por coma); por defecto import@tplogist.com.
 */
export function correosEquipo(): string[] {
  const raw = process.env.AGENTE_EQUIPO_EMAILS || TP_CORREO_OPERACIONES
  return raw.split(/[,;\s]+/).map(s => s.trim()).filter(Boolean)
}

export const esc = (v: unknown) =>
  String(v ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]!))
