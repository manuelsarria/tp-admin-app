import { prisma } from '@/lib/prisma'

/**
 * Avisos que ya se le enviaron al cliente sobre un embarque (pre-aviso y
 * boletines del agente, una vez aprobados). Los ve el cliente en su portal y
 * el equipo en la ficha. Sin destinatarios ni notas del agente: solo qué y
 * cuándo.
 */
export async function avisosEnviados(kind: 'CONTENEDOR' | 'LCL', id: string) {
  const rows = await prisma.agenteCorreo.findMany({
    where: { embarqueKind: kind, embarqueId: id, estado: 'ENVIADO' },
    orderBy: { revisadoAt: 'desc' },
    select: { id: true, tipo: true, asunto: true, revisadoAt: true },
    take: 50,
  })
  // Un boletín por destinatario: se agrupan por tipo + día para el cliente.
  const vistos = new Set<string>()
  return rows
    .filter(r => {
      const k = `${r.tipo}:${r.revisadoAt?.toISOString().slice(0, 10)}`
      if (vistos.has(k)) return false
      vistos.add(k)
      return true
    })
    .map(r => ({ id: r.id, tipo: r.tipo, asunto: r.asunto, enviadoAt: r.revisadoAt }))
}
