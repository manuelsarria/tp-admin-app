import { prisma } from '@/lib/prisma'

/**
 * Qué carga puede ver un cliente (Contenedores de Clientes, LCL de Clientes,
 * fotos de carga).
 *
 * No basta con el `companyId` crudo de la sesión: si un cliente minorista
 * quedó en la empresa genérica de TP (código `TP`), acotar por ella le
 * mostraría la carga de todos los minoristas. Por eso el alcance se arma con
 * lo que sí identifica al cliente:
 *   - su casillero exacto (TP-1871) y sus sub-casilleros (ASG-070 para ASG),
 *     en los modelos que tienen `mailbox` (FclShipment)
 *   - su empresa, salvo la genérica `TP`
 *   - lo que se le asignó directamente por usuario (`userId`)
 *
 * `TP-1871` nunca alcanza a `TP-100`.
 */

export interface ClienteSesion {
  id?: string | null
  role?: string | null
  mailbox?: string | null
  companyId?: string | null
}

export const ROLES_CLIENTE = ['BUSINESS_USER', 'CUSTOMER_USER'] as const

/** Código de la empresa genérica de TP Logistics: agrupa a todos los minoristas. */
const EMPRESA_GENERICA = 'TP'

export function esRolCliente(role?: string | null): boolean {
  return !!role && (ROLES_CLIENTE as readonly string[]).includes(role)
}

/** Personal de TP (ADMIN / WORKER): ve toda la carga sin alcance. */
export function esStaff(role?: string | null): boolean {
  return role === 'ADMIN' || role === 'WORKER'
}

/**
 * Alcance de MBE_MANAGER en los modelos sin casillero (LCL y Contenedores):
 * la carga de empresas cuyo código es un punto MBE.
 */
export const ALCANCE_MBE_EMPRESA = {
  OR: [{ company: { company_id: { startsWith: 'MBE', mode: 'insensitive' } } }],
}

export interface EmpresaCliente {
  id: string
  /** Formas en que el código aparece como casillero: "MBE 084" y "MBE-084". */
  casilleros: string[]
}

/**
 * La empresa del cliente, o `null` si no tiene o si es la genérica `TP`
 * (esa no sirve para acotar: es de todos los minoristas).
 */
export async function empresaDelCliente(user: ClienteSesion): Promise<EmpresaCliente | null> {
  if (!user.companyId) return null
  const empresa = await prisma.company.findUnique({
    where: { id: user.companyId },
    select: { company_id: true },
  })
  const codigo = empresa?.company_id?.trim()
  if (!codigo || codigo.toUpperCase() === EMPRESA_GENERICA) return null
  const casilleros = Array.from(new Set([codigo, codigo.replace(/\s+/g, '-')]))
  return { id: user.companyId, casilleros }
}

function porCasillero(casillero: string) {
  // Sub-casilleros del mismo cliente: ASG → ASG-070. El guion es
  // imprescindible: sin él, "TP-100" alcanzaría a "TP-1001".
  return [{ mailbox: casillero }, { mailbox: { startsWith: `${casillero}-` } }]
}

/**
 * Condición Prisma para los modelos de carga.
 *
 * `conCasillero` va en true para los modelos que tienen `mailbox`
 * (FclShipment). LCL y Contenedores no lo tienen: ahí la empresa se acota por
 * `companyId`, nunca la genérica.
 *
 * Devuelve `null` cuando el usuario no debería ver nada; quien llame tiene que
 * tratarlo como "cero resultados" y no como "sin filtro". Se suma al `where`
 * con `aplicarAlcance`, para no pisar un `OR` de búsqueda.
 */
export async function alcanceDelCliente(
  user: ClienteSesion,
  { conCasillero }: { conCasillero: boolean },
): Promise<{ OR: any[] } | null> {
  const condiciones: any[] = []
  const empresa = await empresaDelCliente(user)

  if (conCasillero) {
    const casillero = user.mailbox?.trim()
    if (casillero) condiciones.push(...porCasillero(casillero))
    for (const c of empresa?.casilleros ?? []) condiciones.push(...porCasillero(c))
  } else if (empresa) {
    condiciones.push({ companyId: empresa.id })
  }

  if (user.id) condiciones.push({ userId: user.id })

  return condiciones.length > 0 ? { OR: condiciones } : null
}

/** Suma el alcance del cliente a un `where` sin pisar sus condiciones. */
export function aplicarAlcance(where: any, alcance: { OR: any[] }) {
  where.AND = [...(where.AND ?? []), alcance]
}
