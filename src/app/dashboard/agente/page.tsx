'use client'

import { useCallback, useEffect, useState } from 'react'
import {
  Box, Typography, Card, CardContent, Button, Chip, Alert, CircularProgress, Dialog, DialogTitle,
  DialogContent, DialogActions, TextField, Tabs, Tab, Snackbar, Stack, Table, TableBody, TableCell,
  TableHead, TableRow,
} from '@mui/material'
import { SmartToy, Send, Visibility, DeleteOutline, PlayArrow, Email, DirectionsBoat } from '@mui/icons-material'

interface Correo {
  id: string
  tipo: 'PREAVISO' | 'BOLETIN'
  embarqueKind: string
  estado: string
  numero: string
  cliente: string
  destinatarios: string[]
  asunto: string
  notaAgente: string | null
  eta: string | null
  error: string | null
  creadoAt: string
  revisadoAt: string | null
  revisadoPor: string | null
}

interface Ejecucion {
  id: string
  iniciadoAt: string
  terminadoAt: string | null
  origen: string
  embarques: number
  preavisos: number
  boletines: number
  resumen: string | null
  hallazgos: { ref: string; cliente: string; eta: string | null; nota: string }[]
  costoUsd: number
  error: string | null
}

const AMARILLO = '#FACC15'
const AMARILLO_OSCURO = '#CA8A04'
const TINTA = '#0A0A0A'
const fmt = (d: string | null) => (d ? new Date(d).toLocaleDateString('es-ES', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' }) : '—')
const fmtHora = (d: string) => new Date(d).toLocaleString('es-ES', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })
const ESTADO_COLOR: Record<string, 'success' | 'default' | 'error' | 'warning'> = {
  ENVIADO: 'success', DESCARTADO: 'default', ERROR: 'error', ENVIANDO: 'warning',
}

export default function AgentePage() {
  const [tab, setTab] = useState<'PENDIENTE' | 'HISTORIAL'>('PENDIENTE')
  const [correos, setCorreos] = useState<Correo[]>([])
  const [ejecs, setEjecs] = useState<Ejecucion[]>([])
  const [costoMes, setCostoMes] = useState(0)
  const [loading, setLoading] = useState(true)
  const [corriendo, setCorriendo] = useState(false)
  const [ocupado, setOcupado] = useState<string | null>(null)
  const [emails, setEmails] = useState<Record<string, string>>({})
  const [preview, setPreview] = useState<{ asunto: string; html: string } | null>(null)
  const [msg, setMsg] = useState<{ text: string; error?: boolean } | null>(null)

  const cargar = useCallback(async () => {
    setLoading(true)
    try {
      const [c, e] = await Promise.all([
        fetch(`/api/agente/correos?estado=${tab}`).then(r => r.json()),
        fetch('/api/agente/ejecutar').then(r => r.json()),
      ])
      setCorreos(c.correos ?? [])
      setEmails(Object.fromEntries((c.correos ?? []).map((x: Correo) => [x.id, x.destinatarios.join(', ')])))
      setEjecs(e.ejecuciones ?? [])
      setCostoMes(e.costoMesUsd ?? 0)
    } finally {
      setLoading(false)
    }
  }, [tab])

  useEffect(() => { cargar() }, [cargar])

  const correr = async (boletin: boolean) => {
    setCorriendo(true)
    try {
      const r = await fetch('/api/agente/ejecutar', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ boletin }),
      })
      const d = await r.json()
      if (!r.ok) throw new Error(d.error)
      setMsg({ text: `Revisé ${d.embarques} embarques: ${d.preavisos} pre-aviso(s) y ${d.boletines} boletín(es) nuevos${d.errorIa ? ' (el análisis IA falló)' : ''}` })
      await cargar()
    } catch (err: any) {
      setMsg({ text: err?.message || 'Error al correr el agente', error: true })
    } finally {
      setCorriendo(false)
    }
  }

  const accion = async (c: Correo, a: 'enviar' | 'descartar') => {
    setOcupado(c.id)
    try {
      const destinatarios = (emails[c.id] ?? '').split(/[,;\s]+/).map(s => s.trim()).filter(Boolean)
      const r = await fetch(`/api/agente/correos/${c.id}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ accion: a, destinatarios }),
      })
      const d = await r.json()
      if (!r.ok) throw new Error(d.error)
      setCorreos(prev => prev.filter(x => x.id !== c.id))
      setMsg({ text: a === 'enviar' ? `Enviado a ${c.cliente}` : 'Descartado' })
    } catch (err: any) {
      setMsg({ text: err?.message || 'Error', error: true })
    } finally {
      setOcupado(null)
    }
  }

  const verPreview = async (c: Correo) => {
    const d = await fetch(`/api/agente/correos/${c.id}`).then(r => r.json())
    if (d.correo) setPreview({ asunto: d.correo.asunto, html: d.correo.html })
  }

  const ultima = ejecs[0]
  const preavisos = correos.filter(c => c.tipo === 'PREAVISO')
  const boletines = correos.filter(c => c.tipo === 'BOLETIN')

  const tarjeta = (c: Correo) => (
    <Card key={c.id} variant="outlined" sx={{ borderRadius: 2, mb: 1.5 }}>
      <CardContent sx={{ pb: '16px !important' }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
          <Chip size="small" label={c.tipo === 'PREAVISO' ? 'Pre-aviso' : 'Boletín'}
            sx={{ bgcolor: c.tipo === 'PREAVISO' ? AMARILLO : TINTA, color: c.tipo === 'PREAVISO' ? TINTA : AMARILLO, fontWeight: 700 }} />
          <Typography sx={{ fontFamily: 'monospace', fontWeight: 700 }}>{c.numero}</Typography>
          <Chip size="small" variant="outlined" label={c.embarqueKind === 'LCL' ? 'LCL' : 'Contenedor'} />
          <Typography sx={{ color: 'text.secondary' }}>· {c.cliente}</Typography>
          <Box sx={{ flex: 1 }} />
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>ETA {fmt(c.eta)}</Typography>
          {tab === 'HISTORIAL' && <Chip size="small" label={c.estado} color={ESTADO_COLOR[c.estado] ?? 'default'} />}
        </Box>

        {c.notaAgente && <Alert severity="warning" icon={<SmartToy fontSize="small" />} sx={{ mt: 1.5, py: 0 }}>{c.notaAgente}</Alert>}
        {c.error && <Alert severity="error" sx={{ mt: 1.5, py: 0 }}>{c.error}</Alert>}

        {tab === 'PENDIENTE' ? (
          <Box sx={{ display: 'flex', gap: 1, mt: 1.5, alignItems: 'center', flexWrap: 'wrap' }}>
            <TextField
              size="small" label="Para" placeholder="correo@cliente.com" sx={{ flex: 1, minWidth: 260 }}
              value={emails[c.id] ?? ''} onChange={e => setEmails(p => ({ ...p, [c.id]: e.target.value }))}
              error={!(emails[c.id] ?? '').trim()}
              helperText={!(emails[c.id] ?? '').trim() ? 'Sin correo del cliente: agréguelo para poder enviar' : undefined}
            />
            <Button size="small" startIcon={<Visibility />} onClick={() => verPreview(c)}>Ver</Button>
            <Button size="small" color="inherit" startIcon={<DeleteOutline />} disabled={ocupado === c.id} onClick={() => accion(c, 'descartar')}>Descartar</Button>
            <Button size="small" variant="contained" startIcon={ocupado === c.id ? <CircularProgress size={14} color="inherit" /> : <Send />}
              disabled={ocupado === c.id || !(emails[c.id] ?? '').trim()} onClick={() => accion(c, 'enviar')}
              sx={{ bgcolor: AMARILLO, color: TINTA, fontWeight: 700, '&:hover': { bgcolor: '#EAB308' } }}>
              Aprobar y enviar
            </Button>
          </Box>
        ) : (
          <Typography variant="body2" sx={{ color: 'text.secondary', mt: 1 }}>
            {c.destinatarios.join(', ') || '—'} · {c.revisadoPor ?? ''} {c.revisadoAt ? `· ${fmtHora(c.revisadoAt)}` : ''}
            <Button size="small" sx={{ ml: 1 }} onClick={() => verPreview(c)}>Ver</Button>
          </Typography>
        )}
      </CardContent>
    </Card>
  )

  return (
    <Box>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, mb: 1, flexWrap: 'wrap' }}>
        <SmartToy sx={{ color: AMARILLO_OSCURO, fontSize: 30 }} />
        <Typography variant="h5" sx={{ fontWeight: 700 }}>Agente Logístico</Typography>
        <Box sx={{ flex: 1 }} />
        <Button variant="outlined" startIcon={<PlayArrow />} disabled={corriendo} onClick={() => correr(false)}>
          Revisar ahora
        </Button>
        <Button variant="outlined" startIcon={<Email />} disabled={corriendo} onClick={() => correr(true)}>
          Preparar boletín ahora
        </Button>
      </Box>
      <Typography variant="body2" sx={{ color: 'text.secondary', mb: 3 }}>
        Todos los días a las 8:00 am revisa los Contenedores de Clientes y LCL de Clientes que todavía no llegan, y prepara el pre-aviso de llegada de los que navegan y llegan en 5 días o menos.
        Los lunes prepara también el boletín semanal de los que ya zarparon. Sin ETA o con la ETA vencida no se le escribe al cliente: queda como pendiente para el equipo. Nada se envía al cliente sin su aprobación.
        {' '}Uso de IA este mes: ${costoMes.toFixed(2)}.
      </Typography>
      {corriendo && <Alert severity="info" icon={<CircularProgress size={18} />} sx={{ mb: 2 }}>El agente está revisando los embarques…</Alert>}

      {ultima && (
        <Card variant="outlined" sx={{ borderRadius: 2, mb: 3, borderLeft: `4px solid ${AMARILLO}` }}>
          <CardContent>
            <Typography variant="subtitle2" sx={{ color: 'text.secondary' }}>
              Última revisión: {fmtHora(ultima.iniciadoAt)} ({ultima.origen === 'CRON' ? 'automática' : 'manual'}) · {ultima.embarques} embarques activos
            </Typography>
            {ultima.resumen && <Typography sx={{ mt: 1, whiteSpace: 'pre-line' }}>{ultima.resumen}</Typography>}
            {ultima.error && <Alert severity="error" sx={{ mt: 1 }}>{ultima.error}</Alert>}
            {ultima.hallazgos?.length > 0 && (
              <Table size="small" sx={{ mt: 2 }}>
                <TableHead>
                  <TableRow>
                    <TableCell>BL / HBL</TableCell><TableCell>Cliente</TableCell><TableCell>ETA</TableCell><TableCell>Qué atender</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {ultima.hallazgos.map(h => (
                    <TableRow key={h.ref}>
                      <TableCell sx={{ fontFamily: 'monospace', whiteSpace: 'nowrap' }}>{h.ref.split(':').slice(1).join(':')}</TableCell>
                      <TableCell>{h.cliente}</TableCell>
                      <TableCell sx={{ whiteSpace: 'nowrap' }}>{h.eta ?? '—'}</TableCell>
                      <TableCell>{h.nota}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      )}

      <Tabs value={tab} onChange={(_, v) => setTab(v)} sx={{ mb: 2 }}>
        <Tab value="PENDIENTE" label="Por aprobar" />
        <Tab value="HISTORIAL" label="Historial" />
      </Tabs>

      {loading ? (
        <Box sx={{ textAlign: 'center', py: 6 }}><CircularProgress /></Box>
      ) : correos.length === 0 ? (
        <Alert severity="success">{tab === 'PENDIENTE' ? 'No hay correos por aprobar.' : 'Todavía no hay historial.'}</Alert>
      ) : tab === 'HISTORIAL' ? (
        correos.map(tarjeta)
      ) : (
        <Stack spacing={3}>
          {preavisos.length > 0 && (
            <Box>
              <Typography variant="h6" sx={{ fontWeight: 700, mb: 1, display: 'flex', alignItems: 'center', gap: 1 }}>
                <DirectionsBoat sx={{ color: AMARILLO_OSCURO }} /> Pre-avisos de llegada ({preavisos.length})
              </Typography>
              {preavisos.map(tarjeta)}
            </Box>
          )}
          {boletines.length > 0 && (
            <Box>
              <Typography variant="h6" sx={{ fontWeight: 700, mb: 1, display: 'flex', alignItems: 'center', gap: 1 }}>
                <Email sx={{ color: AMARILLO_OSCURO }} /> Boletín semanal ({boletines.length})
              </Typography>
              {boletines.map(tarjeta)}
            </Box>
          )}
        </Stack>
      )}

      <Dialog open={!!preview} onClose={() => setPreview(null)} maxWidth="md" fullWidth>
        <DialogTitle sx={{ fontSize: 16 }}>{preview?.asunto}</DialogTitle>
        <DialogContent sx={{ p: 0 }}>
          {preview && <iframe title="Vista previa" srcDoc={preview.html} sandbox="" style={{ width: '100%', height: '75vh', border: 0 }} />}
        </DialogContent>
        <DialogActions><Button onClick={() => setPreview(null)}>Cerrar</Button></DialogActions>
      </Dialog>

      <Snackbar open={!!msg} autoHideDuration={5000} onClose={() => setMsg(null)}>
        <Alert severity={msg?.error ? 'error' : 'success'} onClose={() => setMsg(null)}>{msg?.text}</Alert>
      </Snackbar>
    </Box>
  )
}
