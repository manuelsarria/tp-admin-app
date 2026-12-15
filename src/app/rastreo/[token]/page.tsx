import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { leerRastreoToken } from '@/lib/rastreoToken'
import { avance, cargarEmbarque, ETAPAS } from '@/lib/embarques'
import { LOGO_PATH, TP_AMARILLO, TP_AMARILLO_OSCURO, TP_TINTA, TP_TELEFONO, TP_WHATSAPP, TP_TEL_URL } from '@/lib/marcaTp'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Trazabilidad de su embarque — TP Logistics',
  robots: { index: false, follow: false },
}

// ETD/ETA se guardan a mediodía o medianoche UTC: se muestran en UTC para no correrse un día.
const fecha = (d: Date | null) =>
  d ? d.toLocaleDateString('es-ES', { day: '2-digit', month: 'long', year: 'numeric', timeZone: 'UTC' }) : 'Por confirmar'
const fechaHora = (d: Date) =>
  d.toLocaleDateString('es-ES', { day: '2-digit', month: 'long', year: 'numeric', timeZone: 'America/Panama' })

/**
 * Trazabilidad pública de un embarque: el enlace "Ver trazabilidad" de los
 * correos. Solo datos del propio embarque y eventos visibles al cliente (sin
 * precios, notas internas ni documentos).
 */
export default async function RastreoPage({ params }: { params: { token: string } }) {
  const ref = leerRastreoToken(params.token)
  if (!ref) notFound()
  const e = await cargarEmbarque(ref.kind, ref.id)
  if (!e) notFound()

  const pct = avance(e)
  const actual = ETAPAS.findIndex(s => s.key === e.etapa)

  const dato = (label: string, valor: string | number | null | undefined) =>
    valor == null || valor === '' ? null : (
      <div style={{ padding: '10px 0', borderBottom: '1px solid #F5F5F4', display: 'flex', justifyContent: 'space-between', gap: 16 }}>
        <span style={{ color: '#78716C', fontSize: 14 }}>{label}</span>
        <span style={{ color: TP_TINTA, fontSize: 14, fontWeight: 600, textAlign: 'right' }}>{valor}</span>
      </div>
    )

  return (
    <main style={{ minHeight: '100vh', background: '#FAFAF9', fontFamily: 'Inter, system-ui, -apple-system, Segoe UI, Roboto, sans-serif', padding: '24px 12px' }}>
      <div style={{ maxWidth: 760, margin: '0 auto', background: '#fff', borderRadius: 16, overflow: 'hidden', boxShadow: '0 4px 24px rgba(10,10,10,0.08)' }}>
        <div style={{ background: '#fff', padding: '16px 28px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: `5px solid ${TP_AMARILLO}` }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={LOGO_PATH} alt="TP Logistics" style={{ width: 140, height: 'auto' }} />
          <span style={{ color: '#78716C', fontSize: 13, letterSpacing: 1, textTransform: 'uppercase', fontWeight: 600 }}>Trazabilidad</span>
        </div>

        <div style={{ padding: '28px' }}>
          <p style={{ margin: 0, color: '#78716C', fontSize: 13 }}>{e.kind === 'CONTENEDOR' ? 'BL' : 'HBL'}</p>
          <h1 style={{ margin: '2px 0 4px', fontSize: 26, color: TP_TINTA, fontFamily: 'monospace' }}>{e.numero}</h1>
          <p style={{ margin: 0, color: '#57534E', fontSize: 15 }}>{e.cliente}</p>

          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 16, marginTop: 28 }}>
            <div>
              <p style={{ margin: 0, fontSize: 12, color: '#78716C', textTransform: 'uppercase' }}>Puerto de embarque</p>
              <p style={{ margin: '4px 0', fontSize: 17, fontWeight: 700, color: TP_TINTA }}>{e.origen || '—'}</p>
              <p style={{ margin: 0, fontSize: 13, color: '#57534E' }}>Salida: {fecha(e.etd)}</p>
            </div>
            <div style={{ textAlign: 'right' }}>
              <p style={{ margin: 0, fontSize: 12, color: '#78716C', textTransform: 'uppercase' }}>Puerto de destino</p>
              <p style={{ margin: '4px 0', fontSize: 17, fontWeight: 700, color: TP_TINTA }}>{e.destino || 'Panamá'}</p>
              <p style={{ margin: 0, fontSize: 13, color: '#57534E' }}>
                {e.ata ? `Llegó: ${fecha(e.ata)}` : `Llegada estimada: ${fecha(e.eta)}`}
              </p>
            </div>
          </div>

          <div style={{ marginTop: 20, background: '#F5F5F4', borderRadius: 999, height: 14, overflow: 'hidden' }}>
            <div style={{ width: `${pct}%`, background: TP_AMARILLO, height: '100%', borderRadius: 999 }} />
          </div>
          <p style={{ margin: '6px 0 0', fontSize: 13, color: '#57534E', textAlign: 'center' }}>{pct}% del recorrido</p>

          <div style={{ display: 'flex', marginTop: 28, gap: 4 }}>
            {ETAPAS.map((s, i) => {
              const hecho = i <= actual
              return (
                <div key={s.key} style={{ flex: 1, textAlign: 'center' }}>
                  <div style={{ height: 6, borderRadius: 3, background: hecho ? TP_AMARILLO : '#E7E5E4', marginBottom: 8 }} />
                  <span style={{ fontSize: 12, color: i === actual ? TP_AMARILLO_OSCURO : hecho ? TP_TINTA : '#A8A29E', fontWeight: i === actual ? 700 : 500 }}>
                    {s.label}
                  </span>
                </div>
              )
            })}
          </div>

          <div style={{ marginTop: 28 }}>
            {dato('Contenedor', [e.contenedor, e.tipoContenedor].filter(Boolean).join(' · ') || null)}
            {dato('Buque / viaje', [e.buque, e.viaje].filter(Boolean).join(' · ') || null)}
            {dato('Bultos', e.bultos)}
            {dato('Peso', e.pesoKg != null ? `${Math.round(e.pesoKg).toLocaleString('es-PA')} kg` : null)}
            {dato('Volumen', e.cbm != null ? `${e.cbm.toFixed(2)} CBM` : null)}
            {dato('Mercancía', e.descripcion)}
          </div>

          {e.eventos.length > 0 && (
            <div style={{ marginTop: 28 }}>
              <h2 style={{ fontSize: 16, color: TP_TINTA, margin: '0 0 12px' }}>Historial</h2>
              {e.eventos.map((ev, i) => (
                <div key={i} style={{ borderLeft: `3px solid ${i === 0 ? TP_AMARILLO : '#E7E5E4'}`, padding: '4px 0 12px 14px' }}>
                  <p style={{ margin: 0, fontSize: 14, fontWeight: 600, color: TP_TINTA }}>{ev.titulo}</p>
                  <p style={{ margin: '2px 0 0', fontSize: 12, color: '#78716C' }}>
                    {fechaHora(ev.fecha)}{ev.lugar ? ` · ${ev.lugar}` : ''}
                  </p>
                  {ev.nota && <p style={{ margin: '4px 0 0', fontSize: 13, color: '#57534E' }}>{ev.nota}</p>}
                </div>
              ))}
            </div>
          )}
        </div>

        <div style={{ background: '#FAFAF9', padding: '18px 28px', borderTop: '1px solid #E7E5E4', textAlign: 'center' }}>
          <p style={{ margin: 0, fontSize: 13, color: '#57534E' }}>¿Necesita más información?</p>
          <p style={{ margin: '8px 0 0', display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
            <a href={TP_WHATSAPP} style={{ background: TP_AMARILLO, color: TP_TINTA, padding: '10px 22px', borderRadius: 999, textDecoration: 'none', fontWeight: 700, fontSize: 14 }}>WhatsApp</a>
            <a href={TP_TEL_URL} style={{ background: TP_AMARILLO, color: TP_TINTA, padding: '10px 22px', borderRadius: 999, textDecoration: 'none', fontWeight: 700, fontSize: 14 }}>Llamar</a>
          </p>
          <p style={{ margin: '12px 0 0', fontSize: 11, color: '#A8A29E' }}>TP Logistics — Panamá | {TP_TELEFONO}</p>
        </div>
      </div>
    </main>
  )
}
