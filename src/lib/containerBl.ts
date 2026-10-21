import { z } from 'zod'

/**
 * House BL de FCL que emite TP para un contenedor de cliente (botón "Generar BL"
 * en Contenedores de Clientes). Replica el formato de BL de forwarder que usa la
 * operación (Shipper / Consignee / Notify / ruta / mercancía / fletes) con la
 * marca de TP. Lo que el equipo escribe se guarda en ContainerShipment.blData.
 *
 * Módulo PURO (sin imports de servidor): lo usan el diálogo y el generador de PDF.
 */

export const TP_CARRIER_INFO =
  'TP LOGISTICS\nCalle 5ta y Av 3ra, Edif 9570, Loc D2\nPanamá, República de Panamá'

export const DEFAULT_CLAUSE = 'SHIPPER LOAD STOW WEIGHT COUNT & SEAL'

// Número del HBL: mismo estilo que los HBL de LCL de TP (HBLCH/HBLPA), con FC = FCL.
// Ej.: HBLFC2609001. Secuencia anual.
export const BL_NUMBER_BASE = 'HBLFC'

const text = (max: number) => z.string().trim().max(max).optional().default('')
const num = z.union([z.literal(''), z.null(), z.coerce.number().min(0)]).optional()
  .transform(v => (v === '' || v == null ? null : v))

export const containerBlSchema = z.object({
  hblNumber: z.string().trim().min(1, 'Falta el número de BL').max(40),
  draft: z.boolean().optional().default(true),

  shipper: z.string().trim().min(1, 'Falta el shipper').max(600),
  consignee: z.string().trim().min(1, 'Falta el consignee').max(600),
  notifyParty: text(600),
  carrierInfo: text(600),
  deliveryAgent: text(600),

  preCarriageBy: text(100),
  placeOfReceipt: text(100),
  vesselVoyage: text(100),
  portOfLoading: text(100),
  portOfDischarge: text(100),
  placeOfDelivery: text(100),
  finalDestination: text(100),

  marks: text(600),
  packages: text(100),
  description: z.string().trim().min(1, 'Falta la descripción de la mercancía').max(3000),
  hsCodes: text(600),
  grossWeight: num,
  measurement: num,
  clause: text(200),
  equipmentSummary: text(100),

  currency: text(10),
  freightTerms: z.enum(['PREPAID', 'COLLECT']).optional().default('COLLECT'),
  charges: z.array(z.object({
    description: z.string().trim().max(100),
    amount: z.coerce.number(),
  })).max(12).optional().default([]),

  placeOfIssue: text(100),
  dateOfIssue: z.string().refine(v => !Number.isNaN(Date.parse(v)), 'Fecha inválida'),
})

export type ContainerBlData = z.infer<typeof containerBlSchema>

/** "40HC" → "40' HC", "20GP" → "20' GP". */
export function prettyContainerType(t?: string | null): string {
  if (!t) return ''
  const m = t.trim().toUpperCase().match(/^(\d{2})\s*'?\s*([A-Z]+)$/)
  return m ? `${m[1]}' ${m[2]}` : t.trim().toUpperCase()
}

export function blChargesTotal(charges: { amount: number }[]): number {
  return charges.reduce((acc, c) => acc + (Number(c.amount) || 0), 0)
}

interface ContainerForDefaults {
  containerNumber?: string | null
  containerType?: string | null
  sealNumber?: string | null
  vessel?: string | null
  voyage?: string | null
  portOfLoading?: string | null
  portOfDischarge?: string | null
  departureDate?: Date | string | null
  totalWeight?: number | null
  totalCbm?: number | null
}

interface ConsigneeForDefaults {
  name: string
  address?: string | null
  ruc?: string | null
  dv?: string | null
  phone?: string | null
  email?: string | null
}

/** Primer borrador del BL a partir de lo que ya se sabe del contenedor y del cliente. */
export function defaultBlData(
  c: ContainerForDefaults,
  consignee: ConsigneeForDefaults | null,
  hblNumber: string,
): ContainerBlData {
  const type = prettyContainerType(c.containerType)
  const consigneeLines = consignee
    ? [
        consignee.name,
        consignee.address,
        consignee.ruc ? `RUC ${consignee.ruc}${consignee.dv ? ` DV ${consignee.dv}` : ''}` : null,
        consignee.phone ? `TEL ${consignee.phone}` : null,
        consignee.email,
      ].filter(Boolean).join('\n').toUpperCase()
    : ''
  const departure = c.departureDate ? new Date(c.departureDate) : new Date()

  return {
    hblNumber,
    draft: true,
    shipper: '',
    consignee: consigneeLines,
    notifyParty: 'SAME AS ABOVE',
    carrierInfo: TP_CARRIER_INFO,
    deliveryAgent: TP_CARRIER_INFO,
    preCarriageBy: '',
    placeOfReceipt: '',
    vesselVoyage: [c.vessel, c.voyage].filter(Boolean).join(' ').toUpperCase(),
    portOfLoading: (c.portOfLoading ?? '').toUpperCase(),
    portOfDischarge: (c.portOfDischarge ?? '').toUpperCase(),
    placeOfDelivery: '',
    finalDestination: '',
    marks: [c.containerNumber, c.sealNumber, type].filter(Boolean).join(' / '),
    packages: '',
    description: '',
    hsCodes: '',
    grossWeight: c.totalWeight ?? null,
    measurement: c.totalCbm || null,
    clause: DEFAULT_CLAUSE,
    equipmentSummary: type ? `1X${type} - FCL` : '1X CONTAINER - FCL',
    currency: 'USD',
    freightTerms: 'COLLECT',
    charges: [],
    placeOfIssue: (c.portOfLoading ?? '').toUpperCase(),
    dateOfIssue: departure.toISOString().slice(0, 10),
  }
}
