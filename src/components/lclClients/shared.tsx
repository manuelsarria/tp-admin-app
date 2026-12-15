'use client'

import { useEffect, useRef, useState } from 'react'
import {
  Box, Typography, Dialog, DialogTitle, DialogContent, DialogActions, Button, TextField, MenuItem, Autocomplete, Grid,
  Alert, InputAdornment, CircularProgress, Chip, Checkbox, FormControlLabel,
} from '@mui/material'
import { Inventory2, PictureAsPdf, Send, Visibility } from '@mui/icons-material'
import { BRAND, CONTAINER_TYPES, STATUSES, toInputDate, type ClientContainerStatus } from '@/components/clientContainers/shared'

export const LCL_DOC_KINDS = [
  { key: 'AVISO_AGENTE', label: 'Aviso del agente' },
  { key: 'BL', label: 'BL' },
  { key: 'DMCE', label: 'DMCE' },
  { key: 'FORMULARIO', label: 'Formulario' },
  { key: 'FACTURA', label: 'Factura comercial' },
  { key: 'PACKING_LIST', label: 'Packing list' },
  { key: 'CERTIFICADO', label: 'Certificado' },
  { key: 'OTRO', label: 'Otro' },
]

export const SOURCE_LABEL: Record<string, string> = { AGENTE: 'De otro agente', TP: 'Bodega TP' }

interface ClientOption { key: string; label: string; name: string; companyId: string | null; userId: string | null }

const EMPTY = {
  blNumber: '', clientKey: '', status: 'IN_TRANSIT' as ClientContainerStatus, source: 'AGENTE', lclBookingId: '',
  agentName: '', agentReference: '', mblNumber: '', containerNumber: '', containerType: '', sealNumber: '',
  shippingLine: '', vessel: '', voyage: '', portOfLoading: '', portOfDischarge: '', placeOfDelivery: '',
  shipperName: '', consigneeName: '', pieces: '', packageType: '', totalWeight: '', totalCbm: '', cargoAmount: '',
  marks: '', description: '', hsCode: '', departureDate: '', eta: '', notes: '',
}
type Form = typeof EMPTY

const str = (v: unknown) => (v == null ? '' : String(v))

/** Crear / editar un LCL de cliente. Los datos los llena el equipo comercial; al crear se puede
 * adjuntar el aviso del agente (queda como documento interno) o precargar desde un HBL de TP. */
export function LclFormDialog({ open, onClose, onSaved, initial, bookingId }: {
  open: boolean
  onClose: () => void
  onSaved: (id: string) => void
  initial?: any | null
  /** HBL de TP con el que se abre precargado (botón "Crear LCL" del HBL). */
  bookingId?: string | null
}) {
  const [form, setForm] = useState<Form>(EMPTY)
  const [clients, setClients] = useState<ClientOption[]>([])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(null)
  const [agentPdf, setAgentPdf] = useState<File | null>(null)
  const [bookingQuery, setBookingQuery] = useState('')
  const [bookingOptions, setBookingOptions] = useState<any[]>([])
  const fileInput = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!open) return
    setError(null)
    setInfo(null)
    setAgentPdf(null)
    setForm(initial ? {
      ...EMPTY,
      ...Object.fromEntries(Object.keys(EMPTY).map(k => [k, str(initial[k])])),
      clientKey: initial.userId && initial.itemType === 'user' ? `u:${initial.userId}` : initial.companyId ? `c:${initial.companyId}` : '',
      departureDate: toInputDate(initial.departureDate),
      eta: toInputDate(initial.eta),
      totalCbm: initial.totalCbm ? String(initial.totalCbm) : '',
      cargoAmount: initial.cargoAmount ? String(initial.cargoAmount) : '',
    } as Form : EMPTY)
    fetch('/api/companies/with-users')
      .then(r => (r.ok ? r.json() : []))
      .then((rows: any[]) => setClients(rows.map(r => r.type === 'user'
        ? { key: `u:${r.userId}`, label: `${r.displayLabel}${r.name ? ` (${r.name})` : ''}`, name: r.name ?? r.displayLabel ?? '', companyId: null, userId: r.userId }
        : { key: `c:${r.id}`, label: `${r.company_id ? `${r.company_id} — ` : ''}${r.name}`, name: r.name ?? '', companyId: r.id, userId: null })))
      .catch(() => setClients([]))
    if (bookingId && !initial) loadBooking(bookingId)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initial, bookingId])

  // Buscador de HBL de TP (carga que sale de nuestra bodega).
  useEffect(() => {
    if (!open || initial || bookingQuery.trim().length < 2) { setBookingOptions([]); return }
    const t = setTimeout(() => {
      fetch(`/api/lcl-bookings?search=${encodeURIComponent(bookingQuery.trim())}`)
        .then(r => (r.ok ? r.json() : { bookings: [] }))
        .then(d => setBookingOptions((d.bookings ?? []).slice(0, 20)))
        .catch(() => setBookingOptions([]))
    }, 250)
    return () => clearTimeout(t)
  }, [bookingQuery, open, initial])

  const set = (k: keyof Form) => (e: any) => setForm(f => ({ ...f, [k]: e.target.value }))
  const client = clients.find(c => c.key === form.clientKey) ?? null

  const loadBooking = async (id: string) => {
    setError(null)
    const r = await fetch(`/api/lcl-clientes/from-booking?bookingId=${id}`)
    const d = await r.json().catch(() => ({}))
    if (!r.ok) { setError(d.error || 'No se pudo cargar el HBL'); return }
    if (d.existingId) { setError('Ese HBL ya tiene un LCL de cliente creado. Ábrelo desde la lista.'); return }
    setForm(f => ({ ...f, ...d.form, clientKey: d.clientKey || f.clientKey }))
    setInfo(`Datos tomados del HBL ${d.form.blNumber}${d.clientName ? ` (${d.clientName})` : ''}. Revisa ETA y zarpe antes de guardar.`)
  }

  const save = async () => {
    setSaving(true)
    setError(null)
    try {
      const body: any = {
        ...form,
        companyId: client?.companyId ?? null,
        userId: client?.userId ?? null,
        // Mediodía UTC: la fecha no se corre de día en ninguna zona horaria.
        departureDate: form.departureDate ? `${form.departureDate}T12:00:00Z` : '',
        eta: form.eta ? `${form.eta}T12:00:00Z` : '',
        totalCbm: form.totalCbm || 0,
        cargoAmount: form.cargoAmount || 0,
        lclBookingId: form.lclBookingId || null,
      }
      delete body.clientKey
      if (initial) {
        if (!client) { delete body.companyId; delete body.userId }
        delete body.source
        delete body.lclBookingId
      }
      const r = await fetch(initial ? `/api/lcl-clientes/${initial.id}` : '/api/lcl-clientes', {
        method: initial ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const data = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(data.error || 'No se pudo guardar')
      const id = data.id ?? initial?.id
      // El aviso original del agente queda como documento interno.
      if (!initial && agentPdf) {
        const fd = new FormData()
        fd.append('file', agentPdf)
        fd.append('kind', 'AVISO_AGENTE')
        fd.append('visibleToClient', 'false')
        await fetch(`/api/lcl-clientes/${id}/documents`, { method: 'POST', body: fd }).catch(() => null)
      }
      onSaved(id)
    } catch (e: any) {
      setError(e.message)
    } finally {
      setSaving(false)
    }
  }

  const valid = form.blNumber.trim() && (form.clientKey || initial) && form.departureDate && form.eta

  return (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle sx={{ fontWeight: 800 }}>{initial ? `Editar LCL ${initial.blNumber}` : 'Nuevo LCL de cliente'}</DialogTitle>
      <DialogContent dividers>
        {!initial && (
          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' }, gap: 1.5, mb: 2.5 }}>
            <Box sx={{ p: 1.5, borderRadius: '12px', border: '1px dashed var(--border-mid)', bgcolor: 'var(--hover-soft)' }}>
              <Typography sx={{ fontWeight: 800, fontSize: '0.88rem', display: 'flex', alignItems: 'center', gap: 0.75 }}>
                <PictureAsPdf sx={{ fontSize: 18, color: BRAND }} /> Carga de otro agente
              </Typography>
              <Typography sx={{ fontSize: '0.78rem', color: 'text.secondary', mt: 0.25, mb: 1 }}>
                Adjunta el aviso o BL que mandó el agente; queda en Documentos como interno. Los datos se llenan abajo.
              </Typography>
              <input ref={fileInput} type="file" hidden accept="application/pdf" onChange={e => { const f = e.target.files?.[0]; if (f) setAgentPdf(f); e.target.value = '' }} />
              <Button
                variant="outlined"
                size="small"
                startIcon={<PictureAsPdf />}
                onClick={() => fileInput.current?.click()}
                sx={{ textTransform: 'none', fontWeight: 700 }}
              >
                {agentPdf ? 'Cambiar PDF' : 'Adjuntar PDF del agente'}
              </Button>
              {agentPdf && <Chip size="small" label={agentPdf.name} onDelete={() => setAgentPdf(null)} sx={{ ml: 1, maxWidth: 180 }} />}
            </Box>
            <Box sx={{ p: 1.5, borderRadius: '12px', border: '1px dashed var(--border-mid)', bgcolor: 'var(--hover-soft)' }}>
              <Typography sx={{ fontWeight: 800, fontSize: '0.88rem', display: 'flex', alignItems: 'center', gap: 0.75 }}>
                <Inventory2 sx={{ fontSize: 18, color: BRAND }} /> Sale de nuestra bodega
              </Typography>
              <Typography sx={{ fontSize: '0.78rem', color: 'text.secondary', mt: 0.25, mb: 1 }}>
                Elige el HBL de TP y se copian cliente, carga y MBL.
              </Typography>
              <Autocomplete
                size="small"
                options={bookingOptions}
                filterOptions={x => x}
                getOptionLabel={(o: any) => `${o.hblNumber} — ${o.clientName ?? ''}`}
                onInputChange={(_, v) => setBookingQuery(v)}
                onChange={(_, v: any) => v && loadBooking(v.id)}
                noOptionsText={bookingQuery.trim().length < 2 ? 'Escribe el HBL o el cliente' : 'Sin resultados'}
                renderInput={p => <TextField {...p} placeholder="Buscar HBL de TP…" />}
              />
            </Box>
          </Box>
        )}

        {error && <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>{error}</Alert>}
        {info && <Alert severity="info" sx={{ mb: 2 }} onClose={() => setInfo(null)}>{info}</Alert>}

        <Section title="Cliente y documentos">
          <Grid container spacing={2}>
            <Grid item xs={12} md={7}>
              <Autocomplete
                options={clients}
                value={client}
                onChange={(_, v) => setForm(f => ({ ...f, clientKey: v?.key ?? '' }))}
                getOptionLabel={o => o.label}
                isOptionEqualToValue={(a, b) => a.key === b.key}
                renderInput={p => (
                  <TextField
                    {...p}
                    label="Cliente *"
                    placeholder="Empresa o casillero"
                    helperText={initial && !client
                      ? `Actual: ${initial.clientName ?? '—'}`
                      : !client && form.consigneeName ? `El aviso dice: ${form.consigneeName}` : undefined}
                  />
                )}
              />
            </Grid>
            <Grid item xs={12} md={5}><TextField fullWidth label="HBL *" value={form.blNumber} onChange={set('blNumber')} /></Grid>
            <Grid item xs={12} md={4}><TextField fullWidth label="MBL" value={form.mblNumber} onChange={set('mblNumber')} /></Grid>
            <Grid item xs={6} md={4}>
              <TextField select fullWidth label="Estado" value={form.status} onChange={set('status')}>
                {STATUSES.map(s => <MenuItem key={s.key} value={s.key}>{s.label}</MenuItem>)}
              </TextField>
            </Grid>
            <Grid item xs={6} md={4}>
              <TextField select fullWidth label="Origen" value={form.source} onChange={set('source')} disabled={!!initial}>
                <MenuItem value="AGENTE">{SOURCE_LABEL.AGENTE}</MenuItem>
                <MenuItem value="TP">{SOURCE_LABEL.TP}</MenuItem>
              </TextField>
            </Grid>
            <Grid item xs={6}><TextField fullWidth label="Shipper" value={form.shipperName} onChange={set('shipperName')} /></Grid>
            <Grid item xs={6}><TextField fullWidth label="Consignatario" value={form.consigneeName} onChange={set('consigneeName')} /></Grid>
          </Grid>
        </Section>

        {form.source === 'AGENTE' && (
          <Section title="Agente que avisó (interno — el cliente no lo ve)">
            <Grid container spacing={2}>
              <Grid item xs={7}><TextField fullWidth label="Agente / consolidador" placeholder="CONEXLOG" value={form.agentName} onChange={set('agentName')} /></Grid>
              <Grid item xs={5}><TextField fullWidth label="Su referencia / file" value={form.agentReference} onChange={set('agentReference')} /></Grid>
            </Grid>
          </Section>
        )}

        <Section title="Ruta y buque">
          <Grid container spacing={2}>
            <Grid item xs={12} md={4}><TextField fullWidth label="Puerto de carga" placeholder="Ningbo" value={form.portOfLoading} onChange={set('portOfLoading')} /></Grid>
            <Grid item xs={12} md={4}><TextField fullWidth label="Puerto de descarga" placeholder="Balboa" value={form.portOfDischarge} onChange={set('portOfDischarge')} /></Grid>
            <Grid item xs={12} md={4}><TextField fullWidth label="Lugar de entrega" placeholder="Coco Solo" value={form.placeOfDelivery} onChange={set('placeOfDelivery')} /></Grid>
            <Grid item xs={12} md={4}><TextField fullWidth label="Naviera" placeholder="MAERSK" value={form.shippingLine} onChange={set('shippingLine')} /></Grid>
            <Grid item xs={8} md={5}><TextField fullWidth label="Buque" value={form.vessel} onChange={set('vessel')} /></Grid>
            <Grid item xs={4} md={3}><TextField fullWidth label="Viaje" value={form.voyage} onChange={set('voyage')} /></Grid>
            <Grid item xs={6}><TextField fullWidth type="date" label="Zarpe (ETD) *" InputLabelProps={{ shrink: true }} value={form.departureDate} onChange={set('departureDate')} /></Grid>
            <Grid item xs={6}><TextField fullWidth type="date" label="Llegada (ETA) *" InputLabelProps={{ shrink: true }} value={form.eta} onChange={set('eta')} /></Grid>
          </Grid>
        </Section>

        <Section title="Contenedor consolidado">
          <Grid container spacing={2}>
            <Grid item xs={12} md={4}><TextField fullWidth label="N.º de contenedor" value={form.containerNumber} onChange={set('containerNumber')} /></Grid>
            <Grid item xs={6} md={4}>
              <TextField select fullWidth label="Tipo" value={form.containerType} onChange={set('containerType')}>
                <MenuItem value="">—</MenuItem>
                {CONTAINER_TYPES.map(t => <MenuItem key={t} value={t}>{t}</MenuItem>)}
              </TextField>
            </Grid>
            <Grid item xs={6} md={4}><TextField fullWidth label="Sello" value={form.sealNumber} onChange={set('sealNumber')} /></Grid>
          </Grid>
        </Section>

        <Section title="Carga">
          <Grid container spacing={2}>
            <Grid item xs={6} md={3}><TextField fullWidth type="number" label="Bultos" value={form.pieces} onChange={set('pieces')} /></Grid>
            <Grid item xs={6} md={3}><TextField fullWidth label="Tipo de bulto" placeholder="CARTON" value={form.packageType} onChange={set('packageType')} /></Grid>
            <Grid item xs={6} md={3}><TextField fullWidth type="number" label="Peso" value={form.totalWeight} onChange={set('totalWeight')} InputProps={{ endAdornment: <InputAdornment position="end">kg</InputAdornment> }} /></Grid>
            <Grid item xs={6} md={3}><TextField fullWidth type="number" label="Volumen" value={form.totalCbm} onChange={set('totalCbm')} InputProps={{ endAdornment: <InputAdornment position="end">m³</InputAdornment> }} /></Grid>
            <Grid item xs={12} md={8}><TextField fullWidth multiline minRows={3} label="Descripción de la mercancía" value={form.description} onChange={set('description')} helperText="Sale en el aviso al cliente. No pongas fletes ni costos." /></Grid>
            <Grid item xs={12} md={4}><TextField fullWidth multiline minRows={3} label="Marcas" value={form.marks} onChange={set('marks')} /></Grid>
            <Grid item xs={6} md={4}><TextField fullWidth label="Código HS" value={form.hsCode} onChange={set('hsCode')} /></Grid>
            <Grid item xs={6} md={4}><TextField fullWidth type="number" label="Valor de la carga" value={form.cargoAmount} onChange={set('cargoAmount')} InputProps={{ startAdornment: <InputAdornment position="start">$</InputAdornment> }} /></Grid>
            <Grid item xs={12}><TextField fullWidth multiline minRows={2} label="Notas internas" value={form.notes} onChange={set('notes')} /></Grid>
          </Grid>
        </Section>
      </DialogContent>
      <DialogActions sx={{ px: 3, py: 2 }}>
        <Button onClick={onClose} sx={{ textTransform: 'none' }}>Cancelar</Button>
        <Button
          variant="contained"
          disabled={!valid || saving}
          onClick={save}
          sx={{ textTransform: 'none', fontWeight: 700, bgcolor: '#FACC15', color: '#0A0A0A', '&:hover': { bgcolor: '#EAB308' } }}
        >
          {saving ? 'Guardando…' : initial ? 'Guardar cambios' : 'Crear LCL'}
        </Button>
      </DialogActions>
    </Dialog>
  )
}

/** Revisar y enviar el aviso de llegada al cliente: correos editables, mensaje, vista previa del PDF. */
export function ArrivalNoticeDialog({ open, onClose, onSent, lcl }: {
  open: boolean
  onClose: () => void
  onSent: () => void
  lcl: any
}) {
  const [to, setTo] = useState<string[]>([])
  const [cc, setCc] = useState<string[]>([])
  const [subject, setSubject] = useState('')
  const [message, setMessage] = useState('')
  const [sending, setSending] = useState(false)
  const [previewing, setPreviewing] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open || !lcl) return
    setError(null)
    setTo(lcl.clientEmails ?? [])
    setCc([])
    fetch(`/api/lcl-clientes/${lcl.id}/notice`)
      .then(r => r.json())
      .then(d => { setSubject(d.subject ?? ''); setMessage(d.message ?? '') })
      .catch(() => null)
  }, [open, lcl])

  // Lo que se escribió en el campo sin presionar Enter también cuenta.
  const commit = (list: string[], pending: string) =>
    Array.from(new Set([...list, ...pending.split(/[,;\s]+/)].map(e => e.trim().toLowerCase()).filter(Boolean)))
  const [toInput, setToInput] = useState('')
  const [ccInput, setCcInput] = useState('')
  const EMAIL_RE = /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/
  const finalTo = commit(to, toInput)
  const finalCc = commit(cc, ccInput)
  const invalid = [...finalTo, ...finalCc].filter(e => !EMAIL_RE.test(e))

  const preview = async () => {
    setPreviewing(true)
    try {
      const r = await fetch(`/api/lcl-clientes/${lcl.id}/notice`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ preview: true, message }),
      })
      if (!r.ok) throw new Error('No se pudo generar el PDF')
      window.open(URL.createObjectURL(await r.blob()), '_blank')
    } catch (e: any) {
      setError(e.message)
    } finally {
      setPreviewing(false)
    }
  }

  const send = async () => {
    setSending(true)
    setError(null)
    try {
      const r = await fetch(`/api/lcl-clientes/${lcl.id}/notice`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ to: finalTo, cc: finalCc, subject, message }),
      })
      const d = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(d.error || 'No se pudo enviar')
      setToInput('')
      setCcInput('')
      onSent()
    } catch (e: any) {
      setError(e.message)
    } finally {
      setSending(false)
    }
  }

  const emailField = (label: string, value: string[], onChange: (v: string[]) => void, input: string, onInput: (v: string) => void, helper?: string) => (
    <Autocomplete
      multiple
      freeSolo
      options={[] as string[]}
      value={value}
      inputValue={input}
      onInputChange={(_, v) => onInput(v)}
      onChange={(_, v) => { onChange(commit(v as string[], '')); onInput('') }}
      renderTags={(v, getTagProps) => v.map((e, i) => (
        <Chip {...getTagProps({ index: i })} key={e} label={e} size="small" color={EMAIL_RE.test(e) ? 'default' : 'error'} />
      ))}
      renderInput={p => <TextField {...p} label={label} placeholder="correo@cliente.com y Enter" helperText={helper} />}
    />
  )

  return (
    <Dialog open={open} onClose={sending ? undefined : onClose} maxWidth="md" fullWidth>
      <DialogTitle sx={{ fontWeight: 800 }}>Enviar aviso de llegada — HBL {lcl?.blNumber}</DialogTitle>
      <DialogContent dividers sx={{ display: 'grid', gap: 2 }}>
        {error && <Alert severity="error" onClose={() => setError(null)}>{error}</Alert>}
        {emailField('Para *', to, setTo, toInput, setToInput,
          lcl?.clientEmails?.length ? 'Precargado con los correos del cliente; puedes cambiarlos.' : 'El cliente no tiene correo registrado: escríbelo aquí.')}
        {emailField('CC', cc, setCc, ccInput, setCcInput)}
        {invalid.length > 0 && <Alert severity="warning">Revisa: {invalid.join(', ')}</Alert>}
        <TextField label="Asunto" value={subject} onChange={e => setSubject(e.target.value)} fullWidth />
        <TextField
          label="Comentarios para el cliente"
          value={message}
          onChange={e => setMessage(e.target.value)}
          fullWidth
          multiline
          minRows={7}
          helperText="Va en el correo y en el PDF del aviso. Los datos del embarque y la carga se agregan solos."
        />
        <Typography sx={{ fontSize: '0.82rem', color: 'text.secondary' }}>
          Adjunto: aviso de llegada TP (PDF).
        </Typography>
      </DialogContent>
      <DialogActions sx={{ px: 3, py: 2 }}>
        <Button startIcon={previewing ? <CircularProgress size={14} /> : <Visibility />} onClick={preview} disabled={previewing} sx={{ textTransform: 'none', mr: 'auto' }}>
          Ver PDF
        </Button>
        <Button onClick={onClose} disabled={sending} sx={{ textTransform: 'none' }}>Cancelar</Button>
        <Button
          variant="contained"
          startIcon={sending ? <CircularProgress size={14} color="inherit" /> : <Send />}
          disabled={sending || !finalTo.length || invalid.length > 0 || !subject.trim() || !message.trim()}
          onClick={send}
          sx={{ textTransform: 'none', fontWeight: 700, bgcolor: '#FACC15', color: '#0A0A0A', '&:hover': { bgcolor: '#EAB308' } }}
        >
          {sending ? 'Enviando…' : 'Enviar aviso'}
        </Button>
      </DialogActions>
    </Dialog>
  )
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Box sx={{ mb: 3, '&:last-child': { mb: 0 } }}>
      <Typography sx={{ fontSize: '0.75rem', fontWeight: 800, letterSpacing: '0.06em', color: 'text.secondary', mb: 1.5 }}>{title.toUpperCase()}</Typography>
      {children}
    </Box>
  )
}
