import { prisma } from '@/lib/prisma'

/**
 * Boletín semanal de contenedores.
 *
 * Solo dos fuentes y solo carga que todavía no llega (decisión del usuario
 * 2026-12-15: el boletín tenía "mucha basura" de MBL/HBL viejos):
 *  - DIRECTO (ContainerShipment): Contenedores de Clientes.
 *  - LCL (LclShipment): LCL de Clientes.
 * Los HBL de nuestros consolidados (MBL) NO van aquí. El tipo 'MBL' se
 * conserva solo por compatibilidad con envíos viejos.
 *
 * Reglas que no se negocian:
 *  - Cada destinatario recibe SOLO sus líneas. Un consolidado lleva carga de
 *    varios clientes y ninguno puede ver nombre, bultos ni CBM de otro.
 *  - Los destinatarios los arma el servidor, nunca los manda el navegador.
 *  - Los correos @tplogist.com son de TP (el "notify" de los HBL): no son
 *    destinatarios de cliente.
 *
 * `boletin_envios.lclContainerId` guarda el id del contenedor de cualquiera de
 * las dos fuentes (es texto, sin llave foránea; los cuid no chocan).
 */

export type BoletinKind = 'MBL' | 'DIRECTO' | 'LCL'

/** Estados de cliente que todavía no llegan a Panamá. */
export const ESTADOS_ACTIVOS = ['BOOKED', 'LOADED', 'IN_TRANSIT'] as const
/** Los que ya zarparon: solo estos reciben boletín semanal. */
export const ESTADOS_NAVEGANDO = ['LOADED', 'IN_TRANSIT'] as const

export interface BoletinLine {
  id: string
  hblNumber: string
  clientName: string
  /** Primer correo del cliente (lo usa la pantalla para contar). */
  clientEmail: string | null
  clientEmails: string[]
  packages: number | null
  grossWeightKg: number | null
  cbm: number | null
  description: string | null
  status: string | null
}

export interface BoletinContainer {
  id: string
  kind: BoletinKind
  mblNumber: string
  containerNumber: string | null
  containerType: string | null
  vessel: string | null
  voyage: string | null
  etd: Date | null
  eta: Date | null
  status: string
  portOfLoading: string | null
  portOfDischarge: string | null
  /** Llegada real (ATA), si ya se registró. */
  arrivedAt: Date | null
  bookings: BoletinLine[]
  lastBulletinDate: Date | null
  daysSinceLastBulletin: number | null
}

export const EMAIL_RE = /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/

/** "A@x.com; b@y.com " → ["a@x.com","b@y.com"], sin los de TP ni los inválidos. */
export function parseEmails(...values: (string | null | undefined)[]): string[] {
  const out = new Set<string>()
  for (const v of values) {
    for (const part of (v ?? '').split(/[,;\s]+/)) {
      const e = part.trim().toLowerCase()
      if (EMAIL_RE.test(e) && !/@tplogist\.com$/.test(e)) out.add(e)
    }
  }
  return Array.from(out)
}

/** Correos de una empresa: el de la ficha + los de sus usuarios activos. */
async function companyEmails(companyIds: string[]) {
  if (!companyIds.length) return new Map<string, string[]>()
  const companies = await prisma.company.findMany({
    where: { id: { in: companyIds } },
    select: { id: true, email: true, users: { where: { isActive: true }, select: { email: true } } },
  })
  return new Map(companies.map(c => [c.id, parseEmails(c.email, ...c.users.map(u => u.email))]))
}

async function userEmails(userIds: string[]) {
  if (!userIds.length) return new Map<string, string[]>()
  const users = await prisma.user.findMany({ where: { id: { in: userIds } }, select: { id: true, email: true } })
  return new Map(users.map(u => [u.id, parseEmails(u.email)]))
}

export async function loadBoletinContainers(): Promise<BoletinContainer[]> {
  // Solo lo que todavía no llega: reservado, cargado o navegando. Lo que ya
  // está en puerto, aduana, liberado o entregado no lleva boletín.
  const [directos, lcls] = await Promise.all([
    prisma.containerShipment.findMany({
      where: { status: { in: [...ESTADOS_ACTIVOS] } },
      include: { company: { select: { name: true } } },
      orderBy: { eta: 'asc' },
    }),
    prisma.lclShipment.findMany({
      where: { status: { in: [...ESTADOS_ACTIVOS] }, lclBookingId: null },
      include: { company: { select: { name: true } } },
      orderBy: { eta: 'asc' },
    }),
  ])

  const ids = [...directos.map(d => d.id), ...lcls.map(l => l.id)]
  const envios = await prisma.boletinEnvio.findMany({
    where: { lclContainerId: { in: ids } },
    orderBy: { enviadoAt: 'desc' },
    select: { lclContainerId: true, enviadoAt: true },
  })
  const last = new Map<string, Date>()
  for (const e of envios) if (!last.has(e.lclContainerId)) last.set(e.lclContainerId, e.enviadoAt)

  const byCompanyId = await companyEmails([
    ...(directos.map(d => d.companyId).filter(Boolean) as string[]),
    ...(lcls.map(l => l.companyId).filter(Boolean) as string[]),
  ])
  const idsUsuario = [...directos, ...lcls].filter(d => d.itemType === 'user' && d.userId).map(d => d.userId!)
  const directUsers = await userEmails(idsUsuario)
  // Contenedor asignado a un usuario (no a una empresa): su nombre es el cliente
  const nombreUsuario = new Map((await prisma.user.findMany({
    where: { id: { in: idsUsuario } }, select: { id: true, name: true },
  })).map(u => [u.id, u.name]))
  const clienteDe = (d: { itemType: string | null; userId: string | null; company: { name: string } | null }) =>
    d.company?.name ?? (d.itemType === 'user' && d.userId ? nombreUsuario.get(d.userId) ?? null : null)

  const withMeta = (id: string) => {
    const d = last.get(id) ?? null
    return {
      lastBulletinDate: d,
      daysSinceLastBulletin: d ? Math.floor((Date.now() - d.getTime()) / 86400000) : null,
    }
  }

  const fromDirect: BoletinContainer[] = directos.map(d => {
    const emails = d.itemType === 'user' && d.userId
      ? directUsers.get(d.userId) ?? []
      : d.companyId ? byCompanyId.get(d.companyId) ?? [] : []
    return {
      id: d.id,
      kind: 'DIRECTO',
      mblNumber: d.blNumber,
      containerNumber: d.containerNumber,
      containerType: d.containerType,
      vessel: d.vessel,
      voyage: d.voyage,
      etd: d.departureDate,
      eta: d.eta,
      status: d.status,
      portOfLoading: d.portOfLoading,
      portOfDischarge: d.portOfDischarge,
      arrivedAt: d.arrivedAt,
      ...withMeta(d.id),
      bookings: [{
        id: d.id,
        hblNumber: d.blNumber,
        clientName: clienteDe(d) ?? '—',
        clientEmail: emails[0] ?? null,
        clientEmails: emails,
        packages: null,
        grossWeightKg: d.totalWeight ?? null,
        cbm: d.totalCbm || null,
        description: d.notes,
        status: null,
      }],
    }
  })

  const fromLcl: BoletinContainer[] = lcls.map(l => {
    const emails = l.itemType === 'user' && l.userId
      ? directUsers.get(l.userId) ?? []
      : l.companyId ? byCompanyId.get(l.companyId) ?? [] : []
    return {
      id: l.id,
      kind: 'LCL',
      mblNumber: l.blNumber,
      containerNumber: l.containerNumber,
      containerType: l.containerType,
      vessel: l.vessel,
      voyage: l.voyage,
      etd: l.departureDate,
      eta: l.eta,
      status: l.status,
      portOfLoading: l.portOfLoading,
      portOfDischarge: l.portOfDischarge,
      arrivedAt: l.arrivedAt,
      ...withMeta(l.id),
      bookings: [{
        id: l.id,
        hblNumber: l.blNumber,
        clientName: clienteDe(l) ?? l.consigneeName ?? '—',
        clientEmail: emails[0] ?? null,
        clientEmails: emails,
        packages: l.pieces ?? null,
        grossWeightKg: l.totalWeight ?? null,
        cbm: l.totalCbm || null,
        description: l.description,
        status: null,
      }],
    }
  })

  return [...fromDirect, ...fromLcl].sort((x, y) => (x.eta?.getTime() ?? Infinity) - (y.eta?.getTime() ?? Infinity))
}

export async function loadBoletinContainer(id: string): Promise<BoletinContainer | null> {
  const all = await loadBoletinContainers()
  return all.find(c => c.id === id) ?? null
}

/**
 * Agrupa las líneas por destinatario: cada correo recibe solo las líneas
 * donde aparece. Una empresa con dos HBL en el mismo contenedor recibe un
 * solo correo con sus dos líneas.
 */
export function recipientsFor(container: BoletinContainer) {
  const byEmail = new Map<string, { email: string; name: string; lines: BoletinLine[] }>()
  for (const line of container.bookings) {
    for (const email of line.clientEmails) {
      const r = byEmail.get(email) ?? { email, name: line.clientName, lines: [] }
      r.lines.push(line)
      byEmail.set(email, r)
    }
  }
  return Array.from(byEmail.values())
}
