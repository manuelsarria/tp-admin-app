/**
 * Un hilo de correo por embarque: boletines y pre-aviso de un mismo
 * contenedor o LCL llegan al cliente en UNA conversación.
 *
 * Gmail agrupa por asunto idéntico + References; Outlook y Apple Mail por
 * References / In-Reply-To. Por eso todos los correos del embarque llevan el
 * mismo asunto y apuntan al mismo Message-ID raíz. El tipo de correo
 * (boletín, pre-aviso) va en el título grande del cuerpo, no en el asunto.
 */

export function asuntoEmbarque(e: { contenedor: string | null; numero: string; kind: string }) {
  const doc = e.kind === 'LCL' ? 'HBL' : 'BL'
  return `Embarque ${e.contenedor ? `${e.contenedor} / ` : ''}${doc} ${e.numero} — TP Logistics`
}

/** Encabezados que encadenan el correo al hilo del embarque. */
export function encabezadosHilo(kind: string, id: string): Record<string, string> {
  const raiz = `<embarque.${kind.toLowerCase()}.${id}@tplogist.com>`
  return { 'In-Reply-To': raiz, References: raiz }
}
