import { prisma } from '@/lib/prisma'

/**
 * Boletín semanal de contenedores.
 *
 * Dos fuentes de contenedor:
 *  - MBL (LclContainer): consolidado, un HBL (LclBooking) por cliente.
 *  - DIRECTO (ContainerShipment): contenedor de un solo cliente, cargado en
 *    Admin Carga → Contenedores. No tiene HBL: se muestra como una línea.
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

export type BoletinKind = 'MBL' | 'DIRECTO'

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
  const [mbls, directos] = await Promise.all([
    prisma.lclContainer.findMany({
      where: { status: { not: 'COMPLETED' } },
      include: {
        bookings: {
          select: {
            id: true, hblNumber: true, clientId: true, clientName: true, clientEmail: true,
            packages: true, grossWeightKg: true, cbm: true, description: true, status: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    }),
    // Directos (contenedores de clientes): todos los que no se han entregado.
    prisma.containerShipment.findMany({
      where: { status: { not: 'DELIVERED' } },
      include: { company: { select: { name: true } } },
      orderBy: { createdAt: 'desc' },
    }),
  ])

  const ids = [...mbls.map(m => m.id), ...directos.map(d => d.id)]
  const envios = await prisma.boletinEnvio.findMany({
    where: { lclContainerId: { in: ids } },
    orderBy: { enviadoAt: 'desc' },
    select: { lclContainerId: true, enviadoAt: true },
  })
  const last = new Map<string, Date>()
  for (const e of envios) if (!last.has(e.lclContainerId)) last.set(e.lclContainerId, e.enviadoAt)

  // Correo por HBL: 1) el escrito en el HBL, 2) el del cliente vinculado
  // (usuario, o empresa + sus usuarios).
  const bookingClientIds = mbls.flatMap(m => m.bookings.map(b => b.clientId)).filter(Boolean) as string[]
  const [byUserId, byCompanyId] = await Promise.all([
    userEmails(bookingClientIds),
    companyEmails([
      ...bookingClientIds,
      ...(directos.map(d => d.companyId).filter(Boolean) as string[]),
    ]),
  ])
  const directUsers = await userEmails(directos.filter(d => d.itemType === 'user' && d.userId).map(d => d.userId!))

  const withMeta = (id: string) => {
    const d = last.get(id) ?? null
    return {
      lastBulletinDate: d,
      daysSinceLastBulletin: d ? Math.floor((Date.now() - d.getTime()) / 86400000) : null,
    }
  }

  const fromMbl: BoletinContainer[] = mbls.map(m => ({
    id: m.id,
    kind: 'MBL',
    mblNumber: m.mblNumber,
    containerNumber: m.containerNumber,
    containerType: m.containerType,
    vessel: m.vessel,
    voyage: m.voyage,
    etd: m.etd,
    eta: m.eta,
    status: m.status,
    ...withMeta(m.id),
    bookings: m.bookings.map(b => {
      let emails = parseEmails(b.clientEmail)
      if (!emails.length && b.clientId) emails = byUserId.get(b.clientId) ?? byCompanyId.get(b.clientId) ?? []
      return {
        id: b.id,
        hblNumber: b.hblNumber,
        clientName: b.clientName ?? '—',
        clientEmail: emails[0] ?? null,
        clientEmails: emails,
        packages: b.packages,
        grossWeightKg: b.grossWeightKg,
        cbm: b.cbm,
        description: b.description,
        status: b.status,
      }
    }),
  }))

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
      ...withMeta(d.id),
      bookings: [{
        id: d.id,
        hblNumber: d.blNumber,
        clientName: d.company?.name ?? '—',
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

  return [...fromMbl, ...fromDirect]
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
