import { z } from 'zod'
import type { ClientContainerStatus } from '@prisma/client'

/**
 * Contenedores de Clientes: contenedores completos asignados a un cliente
 * (modelo ContainerShipment). No confundir con los consolidados de TP
 * (CargoManagement, módulo Gestión Contenedor), que solo ve el equipo.
 *
 * El cliente ve su contenedor completo, salvo los eventos y documentos que el
 * equipo marque como internos (`visibleToClient = false`).
 */

export const CLIENT_CONTAINER_STATUSES: ClientContainerStatus[] = [
  'BOOKED', 'LOADED', 'IN_TRANSIT', 'ARRIVED', 'CUSTOMS', 'RELEASED', 'DELIVERED',
]

export const STATUS_LABEL: Record<ClientContainerStatus, string> = {
  BOOKED: 'Reservado',
  LOADED: 'Cargado en origen',
  IN_TRANSIT: 'En tránsito',
  ARRIVED: 'Arribado',
  CUSTOMS: 'En aduana',
  RELEASED: 'Liberado',
  DELIVERED: 'Entregado',
}

export const DOCUMENT_KINDS = ['BL', 'DMCE', 'FORMULARIO', 'FACTURA', 'PACKING_LIST', 'CERTIFICADO', 'OTRO'] as const
export const DOCUMENT_KIND_LABEL: Record<(typeof DOCUMENT_KINDS)[number], string> = {
  BL: 'BL',
  DMCE: 'DMCE',
  FORMULARIO: 'Formulario',
  FACTURA: 'Factura comercial',
  PACKING_LIST: 'Packing list',
  CERTIFICADO: 'Certificado',
  OTRO: 'Otro',
}

/** PDF e imágenes; el tipo real se detecta por los primeros bytes. */
export const DOCUMENT_TYPES: Record<string, string> = {
  'application/pdf': 'pdf',
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
}
export const MAX_DOCUMENT_SIZE = 25 * 1024 * 1024

export function sniffDocument(buf: Buffer): string | null {
  if (buf.length > 4 && buf.subarray(0, 5).toString() === '%PDF-') return 'application/pdf'
  if (buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg'
  if (buf.length > 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png'
  if (buf.length > 12 && buf.subarray(0, 4).toString() === 'RIFF' && buf.subarray(8, 12).toString() === 'WEBP') return 'image/webp'
  return null
}

const optText = z.string().trim().max(200).optional().nullable().transform(v => v || null)
const date = z.string().refine(v => !Number.isNaN(Date.parse(v)), 'Fecha inválida')
const optDate = z.string().optional().nullable()
  .refine(v => !v || !Number.isNaN(Date.parse(v)), 'Fecha inválida')
  .transform(v => (v ? new Date(v) : null))

export const clientContainerSchema = z.object({
  blNumber: z.string().trim().min(1, 'El BL es obligatorio').max(100),
  companyId: z.string().optional().nullable(),
  userId: z.string().optional().nullable(),
  status: z.enum(CLIENT_CONTAINER_STATUSES as [ClientContainerStatus, ...ClientContainerStatus[]]).optional(),
  containerNumber: optText,
  containerType: optText,
  sealNumber: optText,
  shippingLine: optText,
  bookingNumber: optText,
  vessel: optText,
  voyage: optText,
  portOfLoading: optText,
  portOfDischarge: optText,
  departureDate: date,
  eta: date,
  arrivedAt: optDate,
  totalCbm: z.coerce.number().min(0).optional().default(0),
  cargoAmount: z.coerce.number().min(0).optional().default(0),
  // Peso total del BL (kg). Vacío = sin dato (null), no 0.
  totalWeight: z.union([z.literal(''), z.null(), z.coerce.number().min(0)]).optional().transform(v => (v === '' || v == null ? null : v)),
  notes: z.string().trim().max(5000).optional().nullable().transform(v => v || null),
})

// Ojo: `.partial()` NO quita los .default()/.transform(): quien lo use tiene que
// quedarse solo con las llaves que vinieron (ver PATCH /api/client-containers/[id]).
export const clientContainerUpdateSchema = clientContainerSchema.partial().extend({
  // Al cambiar el estado se registra un evento en la línea de tiempo.
  statusNote: z.string().trim().max(500).optional(),
  statusLocation: z.string().trim().max(200).optional(),
})

export const eventSchema = z.object({
  status: z.enum(CLIENT_CONTAINER_STATUSES as [ClientContainerStatus, ...ClientContainerStatus[]]).optional().nullable(),
  title: z.string().trim().min(1, 'Escribe qué pasó').max(200),
  location: optText,
  note: z.string().trim().max(2000).optional().nullable().transform(v => v || null),
  occurredAt: date,
  visibleToClient: z.boolean().optional().default(true),
})

export function isStaffRole(role?: string | null) {
  return role === 'ADMIN' || role === 'WORKER'
}
