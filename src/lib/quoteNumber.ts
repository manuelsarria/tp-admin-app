import { prisma } from '@/lib/prisma'

/**
 * Numeración de cotizaciones (normales y fast).
 *
 * El correlativo sale del número más alto que ya existe con ese prefijo, no de
 * `count()`: contar repite números cuando dos usuarios comparten iniciales o
 * cuando se guardan dos a la vez, y como `quoteNumber` es único eso termina en
 * un 500. `createQuoteWithNumber` reintenta si aun así el número ya se tomó.
 */

/** Iniciales del usuario: dos letras, o 'XX' si no hay nombre utilizable. */
export function getInitials(name: string): string {
  return name.trim().split(/\s+/).slice(0, 2).map(w => w[0]?.toUpperCase() ?? '').join('') || 'XX'
}

export function yearSuffix(): string {
  return new Date().getFullYear().toString().slice(-2)
}

/** Correlativo más alto ya emitido con ese prefijo (0 si no hay ninguno). */
async function lastSequence(
  findLatest: (prefix: string) => Promise<string | null>,
  prefix: string,
): Promise<number> {
  const latest = await findLatest(prefix)
  if (!latest) return 0
  return Number(latest.slice(prefix.length)) || 0
}

const latestOf = (model: { findFirst: Function }) => async (prefix: string) => {
  const last = await model.findFirst({
    where: { quoteNumber: { startsWith: prefix } },
    orderBy: { quoteNumber: 'desc' },
    select: { quoteNumber: true },
  })
  return last?.quoteNumber ?? null
}

/** Fast quote: TP + iniciales + año + correlativo (TPMS260001). */
export async function fastQuoteNumber(userName: string): Promise<string> {
  const prefix = `TP${getInitials(userName)}${yearSuffix()}`
  const seq = await lastSequence(latestOf(prisma.fastQuote), prefix)
  return `${prefix}${String(seq + 1).padStart(4, '0')}`
}

/**
 * Cotización normal. El correlativo es uno solo para LCL y FCL, así que se
 * mira el más alto de los dos formatos.
 */
export async function normalQuoteNumber(type: 'LCL' | 'FCL', userName: string): Promise<string> {
  const initials = getInitials(userName)
  const year = yearSuffix()
  const lcl = `QT-${initials}-LCL-${year}-`
  const fcl = `QT-${initials}/${year}-`
  const seqs = await Promise.all([lcl, fcl].map(p => lastSequence(latestOf(prisma.quote), p)))
  const seq = String(Math.max(...seqs) + 1).padStart(4, '0')
  return type === 'LCL' ? `${lcl}${seq}` : `${fcl}${seq}`
}

/**
 * Crea la cotización reintentando si el número ya estaba tomado (P2002).
 * `build` se vuelve a llamar en cada intento, así que recalcula el número.
 */
export async function createQuoteWithNumber<T>(
  build: () => Promise<T>,
  intentos = 5,
): Promise<T> {
  for (let intento = 0; ; intento++) {
    try {
      return await build()
    } catch (error: any) {
      const numeroTomado = error?.code === 'P2002'
      if (!numeroTomado || intento >= intentos - 1) throw error
    }
  }
}
