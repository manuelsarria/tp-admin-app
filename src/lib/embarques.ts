import { prisma } from '@/lib/prisma'
import type { RastreoKind } from '@/lib/rastreoToken'

/**
 * Vista única de un embarque de cliente (Contenedor de Clientes o LCL de
 * Clientes): la usan la página pública de trazabilidad y el agente logístico.
 * Los dos modelos comparten los estados de ClientContainerStatus; aquí se
 * llevan a una escala de etapas en español.
 */

export type Etapa = 'RESERVADO' | 'EN_TRANSITO' | 'ARRIBADO' | 'ADUANA' | 'LIBERADO' | 'ENTREGADO'

export const ETAPAS: { key: Etapa; label: string }[] = [
  { key: 'RESERVADO', label: 'Reservado en origen' },
  { key: 'EN_TRANSITO', label: 'En tránsito' },
  { key: 'ARRIBADO', label: 'Arribó a Panamá' },
  { key: 'ADUANA', label: 'En aduana' },
  { key: 'LIBERADO', label: 'Liberado' },
  { key: 'ENTREGADO', label: 'Entregado' },
]

export interface EventoEmbarque {
  titulo: string
  lugar: string | null
  nota: string | null
  fecha: Date
}

export interface Embarque {
  kind: RastreoKind
  id: string
  /** BL (contenedor) o HBL (LCL) que ve el cliente. */
  numero: string
  cliente: string
  contenedor: string | null
  tipoContenedor: string | null
  buque: string | null
  viaje: string | null
  origen: string | null
  destino: string | null
  etd: Date | null
  eta: Date | null
  ata: Date | null
  etapa: Etapa
  bultos: number | null
  pesoKg: number | null
  cbm: number | null
  descripcion: string | null
  eventos: EventoEmbarque[]
}

const DE_CLIENTE: Record<string, Etapa> = {
  BOOKED: 'RESERVADO',
  LOADED: 'EN_TRANSITO',
  IN_TRANSIT: 'EN_TRANSITO',
  ARRIVED: 'ARRIBADO',
  CUSTOMS: 'ADUANA',
  RELEASED: 'LIBERADO',
  DELIVERED: 'ENTREGADO',
}

export function etapaDeCliente(status: string): Etapa {
  return DE_CLIENTE[status] ?? 'EN_TRANSITO'
}

/** Avance del viaje en %: por tiempo entre zarpe y llegada mientras navega. */
export function avance(e: Pick<Embarque, 'etapa' | 'etd' | 'eta'>): number {
  if (e.etapa === 'RESERVADO') return 0
  if (e.etapa !== 'EN_TRANSITO') return 100
  if (!e.etd || !e.eta || e.eta <= e.etd) return 50
  const p = ((Date.now() - e.etd.getTime()) / (e.eta.getTime() - e.etd.getTime())) * 100
  return Math.round(Math.min(95, Math.max(5, p)))
}

const evento = (e: { title: string; location: string | null; note: string | null; occurredAt: Date }): EventoEmbarque => ({
  titulo: e.title, lugar: e.location, nota: e.note, fecha: e.occurredAt,
})

/** Nombre del cliente: la empresa, o el usuario si se le asignó directo. */
async function nombreCliente(d: { company: { name: string } | null; itemType: string | null; userId: string | null }) {
  if (d.company?.name) return d.company.name
  if (d.userId) {
    const u = await prisma.user.findUnique({ where: { id: d.userId }, select: { name: true } })
    if (u?.name) return u.name
  }
  return null
}

/** Un embarque por tipo + id, con su línea de tiempo visible al cliente. */
export async function cargarEmbarque(kind: RastreoKind, id: string): Promise<Embarque | null> {
  if (kind === 'CONTENEDOR') {
    const c = await prisma.containerShipment.findUnique({
      where: { id },
      omit: { blData: true },
      include: {
        company: { select: { name: true } },
        events: { where: { visibleToClient: true }, orderBy: { occurredAt: 'desc' } },
      },
    })
    if (!c) return null
    return {
      kind, id,
      numero: c.blNumber,
      cliente: (await nombreCliente(c)) ?? '—',
      contenedor: c.containerNumber,
      tipoContenedor: c.containerType,
      buque: c.vessel,
      viaje: c.voyage,
      origen: c.portOfLoading,
      destino: c.portOfDischarge,
      etd: c.departureDate,
      eta: c.eta,
      ata: c.arrivedAt,
      etapa: etapaDeCliente(c.status),
      bultos: null,
      pesoKg: c.totalWeight,
      cbm: c.totalCbm || null,
      descripcion: null,
      eventos: c.events.map(evento),
    }
  }

  const l = await prisma.lclShipment.findUnique({
    where: { id },
    include: {
      company: { select: { name: true } },
      events: { where: { visibleToClient: true }, orderBy: { occurredAt: 'desc' } },
    },
  })
  if (!l) return null
  return {
    kind, id,
    numero: l.blNumber,
    cliente: (await nombreCliente(l)) ?? l.consigneeName ?? '—',
    contenedor: l.containerNumber,
    tipoContenedor: l.containerType,
    buque: l.vessel,
    viaje: l.voyage,
    origen: l.portOfLoading,
    destino: l.portOfDischarge,
    etd: l.departureDate,
    eta: l.eta,
    ata: l.arrivedAt,
    etapa: etapaDeCliente(l.status),
    bultos: l.pieces,
    pesoKg: l.totalWeight,
    cbm: l.totalCbm || null,
    descripcion: l.description,
    eventos: l.events.map(evento),
  }
}
