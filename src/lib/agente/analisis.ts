import Anthropic from '@anthropic-ai/sdk'

/**
 * Análisis de la IA sobre los embarques activos: un resumen para el equipo y
 * una nota por embarque que necesite atención. La IA NO escribe lo que recibe
 * el cliente (eso es plantilla fija con datos del sistema); solo revisa.
 *
 * Costo: una llamada por corrida con unos pocos miles de tokens — centavos.
 */

export const MODELO_AGENTE = process.env.AGENTE_MODEL || 'claude-opus-5-5'
// Precio por millón de tokens (entrada / salida) de claude-opus-5-5
const PRECIO = { entrada: 4, salida: 20 }

export interface EmbarqueParaAnalisis {
  ref: string
  numero: string
  cliente: string
  etapa: string
  origen: string | null
  destino: string | null
  etd: string | null
  eta: string | null
  diasParaEta: number | null
  tieneCorreo: boolean
  ultimoBoletinHaceDias: number | null
}

export interface ResultadoAnalisis {
  resumen: string
  notas: { ref: string; nota: string }[]
  costoUsd: number
}

const SCHEMA = {
  type: 'object',
  properties: {
    resumen: { type: 'string' },
    notas: {
      type: 'array',
      items: {
        type: 'object',
        properties: { ref: { type: 'string' }, nota: { type: 'string' } },
        required: ['ref', 'nota'],
        additionalProperties: false,
      },
    },
  },
  required: ['resumen', 'notas'],
  additionalProperties: false,
}

const SYSTEM = `Eres el agente logístico de TP Logistics, un agente de carga en Panamá. Revisas los embarques activos de los clientes que todavía no llegan a Panamá: contenedores completos de clientes (CONTENEDOR) y carga suelta de clientes (LCL). Los en tránsito reciben un boletín semanal y un pre-aviso de llegada 5 días antes del ETA.

Tu trabajo es que el equipo de operaciones no pierda nada de vista. Con los datos que recibes:
- Escribe "resumen": 3 a 6 frases en español, directas, para el equipo: cuántos embarques activos hay, cuáles llegan esta semana y qué hay que atender primero.
- Escribe "notas": una por embarque que necesite acción, con su "ref" exacta. Ejemplos de acción: la ETA ya pasó y no está marcado como arribado (pedir confirmación a la naviera y actualizar la fecha), no tiene ETA, no tiene correo del cliente, zarpe vencido y sigue como reservado, llega en 5 días o menos. Máximo 2 frases por nota, en imperativo, diciendo qué hacer.
- El boletín semanal y el pre-aviso los prepara este mismo agente para que el equipo los apruebe: no pidas "enviar el boletín" ni "preparar el pre-aviso". Anota solo lo que un humano debe corregir o confirmar (fechas, estado, correo, cliente).
- No inventes datos ni fechas: usa solo lo que viene en el JSON. Si un embarque está en orden, no le pongas nota.
- "hoy" es la fecha que te indican. Las fechas están en formato AAAA-MM-DD.`

export async function analizarEmbarques(hoy: string, embarques: EmbarqueParaAnalisis[]): Promise<ResultadoAnalisis> {
  const apiKey = process.env.ANTHROPIC_API_KEY
  if (!apiKey) throw new Error('ANTHROPIC_API_KEY no está configurado')
  const client = new Anthropic({ apiKey })

  const res = await client.messages.create({
    model: MODELO_AGENTE,
    max_tokens: 8000,
    system: SYSTEM,
    output_config: { effort: 'low', format: { type: 'json_schema', schema: SCHEMA } },
    messages: [{
      role: 'user',
      content: `Hoy: ${hoy}\n\nEmbarques activos (${embarques.length}):\n${JSON.stringify(embarques)}`,
    }],
  })

  const costoUsd = (res.usage.input_tokens * PRECIO.entrada + res.usage.output_tokens * PRECIO.salida) / 1_000_000
  if (res.stop_reason === 'refusal' || res.stop_reason === 'max_tokens') {
    throw new Error(`La IA no completó el análisis (${res.stop_reason})`)
  }
  const texto = res.content.find((b): b is Anthropic.TextBlock => b.type === 'text')?.text ?? ''
  const data = JSON.parse(texto) as Omit<ResultadoAnalisis, 'costoUsd'>
  return { resumen: data.resumen, notas: data.notas ?? [], costoUsd }
}
