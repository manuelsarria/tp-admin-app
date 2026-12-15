import { z } from 'zod'
import type { ClientContainerStatus } from '@prisma/client'
import { CLIENT_CONTAINER_STATUSES } from '@/lib/clientContainers'

/**
 * LCL de Clientes: carga suelta de un cliente (modelo LclShipment), con el
 * mismo ciclo de estados que Contenedores de Clientes y su aviso de llegada.
 *
 * Dos orígenes:
 *  - AGENTE: la consolidó otro agente (ej. CONEXLOG) y nos mandó su aviso; se
 *    sube aquí y se le reenvía al cliente con la marca de TP.
 *  - TP: sale de nuestra bodega; se crea desde el HBL (`lclBookingId`).
 */

export const LCL_SOURCES = ['AGENTE', 'TP'] as const
export type LclSource = (typeof LCL_SOURCES)[number]

export const LCL_DOCUMENT_KINDS = ['AVISO_AGENTE', 'BL', 'DMCE', 'FORMULARIO', 'FACTURA', 'PACKING_LIST', 'CERTIFICADO', 'OTRO'] as const

/**
 * Documentos del LCL que el cliente nunca ve, aunque alguien los marque
 * visibles: el aviso original del otro agente es solo para TP.
 */
export const LCL_DOC_KINDS_SOLO_TP = ['AVISO_AGENTE'] as const

/** Condición Prisma de los documentos de LCL que un cliente puede ver. */
export const LCL_DOCS_VISIBLES_CLIENTE = {
  visibleToClient: true,
  kind: { notIn: [...LCL_DOC_KINDS_SOLO_TP] as string[] },
}

const optText = z.string().trim().max(200).optional().nullable().transform(v => v || null)
const optLong = z.string().trim().max(4000).optional().nullable().transform(v => v || null)
const date = z.string().refine(v => !Number.isNaN(Date.parse(v)), 'Fecha inválida')
const optDate = z.string().optional().nullable()
  .refine(v => !v || !Number.isNaN(Date.parse(v)), 'Fecha inválida')
  .transform(v => (v ? new Date(v) : null))
// Vacío = sin dato (null), no 0.
const optNum = z.union([z.literal(''), z.null(), z.coerce.number().min(0)]).optional().transform(v => (v === '' || v == null ? null : v))

export const lclShipmentSchema = z.object({
  blNumber: z.string().trim().min(1, 'El HBL es obligatorio').max(100),
  companyId: z.string().optional().nullable(),
  userId: z.string().optional().nullable(),
  status: z.enum(CLIENT_CONTAINER_STATUSES as [ClientContainerStatus, ...ClientContainerStatus[]]).optional(),
  source: z.enum(LCL_SOURCES).optional(),
  lclBookingId: z.string().optional().nullable().transform(v => v || null),
  agentName: optText,
  agentReference: optText,
  mblNumber: optText,
  containerNumber: optText,
  containerType: optText,
  sealNumber: optText,
  shippingLine: optText,
  vessel: optText,
  voyage: optText,
  portOfLoading: optText,
  portOfDischarge: optText,
  placeOfDelivery: optText,
  shipperName: optText,
  consigneeName: optText,
  pieces: z.union([z.literal(''), z.null(), z.coerce.number().int().min(0)]).optional().transform(v => (v === '' || v == null ? null : v)),
  packageType: optText,
  totalWeight: optNum,
  totalCbm: z.coerce.number().min(0).optional().default(0),
  cargoAmount: z.coerce.number().min(0).optional().default(0),
  marks: optLong,
  description: optLong,
  hsCode: optText,
  departureDate: date,
  eta: date,
  arrivedAt: optDate,
  notes: z.string().trim().max(5000).optional().nullable().transform(v => v || null),
})

// Igual que en clientContainers: `.partial()` NO quita los .default()/.transform();
// el PATCH se queda solo con las llaves que vinieron.
export const lclShipmentUpdateSchema = lclShipmentSchema.partial().extend({
  statusNote: z.string().trim().max(500).optional(),
  statusLocation: z.string().trim().max(200).optional(),
})

const EMAIL_RE = /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/
const emailList = z.array(z.string().trim().toLowerCase().refine(v => EMAIL_RE.test(v), 'Correo inválido')).max(20)

export const arrivalNoticeSchema = z.object({
  to: emailList.min(1, 'Escribe al menos un correo'),
  cc: emailList.optional().default([]),
  subject: z.string().trim().min(1).max(300),
  message: z.string().trim().min(1, 'Escribe el mensaje para el cliente').max(5000),
})

/** Texto por defecto del aviso; el equipo lo edita antes de enviar. */
export function defaultNoticeMessage(s: { eta?: Date | string | null; portOfDischarge?: string | null }) {
  const eta = s.eta ? new Date(s.eta).toLocaleDateString('es-ES', { day: '2-digit', month: 'long', year: 'numeric', timeZone: 'UTC' }) : null
  return [
    'Estimado cliente:',
    '',
    `Le notificamos el próximo arribo de su mercancía carga suelta (LCL) en referencia${eta ? `, con fecha estimada de llegada el ${eta}` : ''}${s.portOfDischarge ? ` al puerto de ${s.portOfDischarge}` : ''}.`,
    '',
    'Por favor envíenos la factura comercial y la lista de empaque, y confírmenos si la mercancía requiere algún permiso (APA, cuarentena, CONAPRED u otro).',
    '',
    'Le agradecemos confirmar el recibido de este aviso.',
  ].join('\n')
}

/**
 * Lo que el cliente NO ve de su LCL en el portal: el agente que nos avisó y su
 * referencia, las notas internas, el valor declarado, el HBL interno de TP y
 * los avisos de llegada enviados (correos y destinatarios del equipo). Se quita en el
 * servidor; el navegador nunca los recibe.
 */
export function sinDatosInternos<T extends Record<string, any>>(row: T) {
  const {
    agentName: _a, agentReference: _b, notes: _c, cargoAmount: _d, lclBookingId: _e, lastNoticeAt: _f,
    notices: _g, clientEmails: _h, booking: _i,
    ...rest
  } = row
  return rest
}
