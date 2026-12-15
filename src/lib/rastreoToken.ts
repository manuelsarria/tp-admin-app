import crypto from 'crypto'
import { appUrl } from '@/lib/marcaTp'

/**
 * Enlace público de trazabilidad (/rastreo/{token}) que va en los correos al
 * cliente. El token es el tipo + id del embarque firmado con HMAC: no se puede
 * adivinar ni cambiar para ver la carga de otro cliente, y no hace falta
 * guardarlo en la base.
 *
 *  - CONTENEDOR: Contenedor de Clientes (ContainerShipment).
 *  - LCL: LCL de Clientes (LclShipment).
 *
 * Los HBL de los consolidados de TP no tienen enlace público.
 */

export type RastreoKind = 'CONTENEDOR' | 'LCL'

const KINDS: RastreoKind[] = ['CONTENEDOR', 'LCL']

function secret() {
  const s = process.env.RASTREO_SECRET || process.env.NEXTAUTH_SECRET
  if (!s) throw new Error('NEXTAUTH_SECRET no está configurado')
  return s
}

function firma(payload: string) {
  return crypto.createHmac('sha256', secret()).update(payload).digest('base64url').slice(0, 22)
}

export function rastreoToken(kind: RastreoKind, id: string) {
  const payload = Buffer.from(`${kind}:${id}`).toString('base64url')
  return `${payload}.${firma(payload)}`
}

export function leerRastreoToken(token: string): { kind: RastreoKind; id: string } | null {
  const [payload, sig] = (token || '').split('.')
  if (!payload || !sig) return null
  const esperada = firma(payload)
  if (sig.length !== esperada.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(esperada))) return null
  const [kind, id] = Buffer.from(payload, 'base64url').toString().split(':')
  if (!KINDS.includes(kind as RastreoKind) || !id) return null
  return { kind: kind as RastreoKind, id }
}

export function rastreoUrl(kind: RastreoKind, id: string) {
  return `${appUrl()}/rastreo/${rastreoToken(kind, id)}`
}
