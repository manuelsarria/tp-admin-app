import { prisma } from '@/lib/prisma'
import { parseEmails } from '@/lib/boletin'
import { etapaDeCliente, type Embarque } from '@/lib/embarques'

/**
 * Embarques que revisa el agente logístico. Solo dos fuentes y solo carga que
 * todavía no llega a Panamá:
 *  - CONTENEDOR (ContainerShipment): Contenedores de Clientes.
 *  - LCL (LclShipment sin HBL de TP): LCL de Clientes.
 * Los HBL/MBL de los consolidados de TP NO entran.
 *
 * Los destinatarios los arma el servidor: el correo de la empresa + sus
 * usuarios activos, o el del usuario si el embarque se le asignó directo.
 * Los @tplogist.com nunca son destinatarios de cliente (parseEmails).
 */

/** Estados que todavía no llegan a Panamá. */
export const ESTADOS_ACTIVOS = ['BOOKED', 'LOADED', 'IN_TRANSIT'] as const
/** Los que ya zarparon: solo estos reciben boletín semanal y pre-aviso. */
export const ESTADOS_NAVEGANDO = ['LOADED', 'IN_TRANSIT'] as const

export interface LineaAgente {
  embarque: Embarque
  /** Estado crudo (ClientContainerStatus). */
  status: string
  emails: string[]
  diasDesdeUltimoBoletin: number | null
}

async function correosPorEmpresa(companyIds: string[]) {
  if (!companyIds.length) return new Map<string, string[]>()
  const companies = await prisma.company.findMany({
    where: { id: { in: companyIds } },
    select: { id: true, email: true, users: { where: { isActive: true }, select: { email: true } } },
  })
  return new Map(companies.map(c => [c.id, parseEmails(c.email, ...c.users.map(u => u.email))]))
}

export async function embarquesActivos(): Promise<LineaAgente[]> {
  const [contenedores, lcls] = await Promise.all([
    prisma.containerShipment.findMany({
      where: { status: { in: [...ESTADOS_ACTIVOS] } },
      omit: { blData: true },
      include: { company: { select: { name: true } } },
      orderBy: { eta: 'asc' },
    }),
    prisma.lclShipment.findMany({
      where: { status: { in: [...ESTADOS_ACTIVOS] }, lclBookingId: null },
      include: { company: { select: { name: true } } },
      orderBy: { eta: 'asc' },
    }),
  ])

  const ids = [...contenedores.map(c => c.id), ...lcls.map(l => l.id)]
  const envios = ids.length
    ? await prisma.boletinEnvio.findMany({
      where: { lclContainerId: { in: ids } },
      orderBy: { enviadoAt: 'desc' },
      select: { lclContainerId: true, enviadoAt: true },
    })
    : []
  const ultimo = new Map<string, Date>()
  for (const e of envios) if (!ultimo.has(e.lclContainerId)) ultimo.set(e.lclContainerId, e.enviadoAt)

  const todos = [...contenedores, ...lcls]
  const porEmpresa = await correosPorEmpresa(todos.map(d => d.companyId).filter(Boolean) as string[])
  const idsUsuario = todos.filter(d => d.userId && (d.itemType === 'user' || !d.companyId)).map(d => d.userId!)
  const usuarios = idsUsuario.length
    ? await prisma.user.findMany({ where: { id: { in: idsUsuario } }, select: { id: true, name: true, email: true } })
    : []
  const porUsuario = new Map(usuarios.map(u => [u.id, u]))

  const destino = (d: { companyId: string | null; userId: string | null; itemType: string | null }) => {
    if (d.userId && (d.itemType === 'user' || !d.companyId)) {
      const u = porUsuario.get(d.userId)
      return { emails: u ? parseEmails(u.email) : [], nombre: u?.name ?? null }
    }
    return { emails: d.companyId ? porEmpresa.get(d.companyId) ?? [] : [], nombre: null }
  }
  const dias = (id: string) => {
    const d = ultimo.get(id)
    return d ? Math.floor((Date.now() - d.getTime()) / 86400000) : null
  }

  const out: LineaAgente[] = []
  for (const c of contenedores) {
    const dst = destino(c)
    out.push({
      status: c.status,
      emails: dst.emails,
      diasDesdeUltimoBoletin: dias(c.id),
      embarque: {
        kind: 'CONTENEDOR', id: c.id,
        numero: c.blNumber,
        cliente: c.company?.name ?? dst.nombre ?? '—',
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
        descripcion: null, // `notes` del contenedor es texto libre del equipo
        eventos: [],
      },
    })
  }
  for (const l of lcls) {
    const dst = destino(l)
    out.push({
      status: l.status,
      emails: dst.emails,
      diasDesdeUltimoBoletin: dias(l.id),
      embarque: {
        kind: 'LCL', id: l.id,
        numero: l.blNumber,
        cliente: l.company?.name ?? dst.nombre ?? l.consigneeName ?? '—',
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
        eventos: [],
      },
    })
  }
  return out.sort((x, y) => (x.embarque.eta?.getTime() ?? Infinity) - (y.embarque.eta?.getTime() ?? Infinity))
}
