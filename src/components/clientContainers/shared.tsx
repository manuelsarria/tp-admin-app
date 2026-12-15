'use client'

import { useEffect, useState } from 'react'
import {
  Box, Typography, Chip, Dialog, DialogTitle, DialogContent, DialogActions, Button, TextField, MenuItem,
  Autocomplete, Grid, Alert, InputAdornment,
} from '@mui/material'
import { DirectionsBoat, Anchor, Schedule } from '@mui/icons-material'

export const BRAND = '#CA8A04'
export const MONO = 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace'

export type ClientContainerStatus = 'BOOKED' | 'LOADED' | 'IN_TRANSIT' | 'ARRIVED' | 'CUSTOMS' | 'RELEASED' | 'DELIVERED'

export const STATUSES: { key: ClientContainerStatus; label: string; color: string }[] = [
  { key: 'BOOKED', label: 'Reservado', color: '#64748B' },
  { key: 'LOADED', label: 'Cargado en origen', color: '#8B5CF6' },
  { key: 'IN_TRANSIT', label: 'En tránsito', color: '#0EA5E9' },
  { key: 'ARRIVED', label: 'Arribado', color: '#F59E0B' },
  { key: 'CUSTOMS', label: 'En aduana', color: '#F97316' },
  { key: 'RELEASED', label: 'Liberado', color: '#10B981' },
  { key: 'DELIVERED', label: 'Entregado', color: '#059669' },
]
export const statusOf = (k?: string | null) => STATUSES.find(s => s.key === k) ?? STATUSES[2]

export const CONTAINER_TYPES = ['20GP', '40GP', '40HC', '45HC', '20RF', '40RF', '20OT', '40OT', '20FR', '40FR']

export const DOC_KINDS = [
  { key: 'BL', label: 'BL' },
  { key: 'DMCE', label: 'DMCE' },
  { key: 'FORMULARIO', label: 'Formulario' },
  { key: 'FACTURA', label: 'Factura comercial' },
  { key: 'PACKING_LIST', label: 'Packing list' },
  { key: 'CERTIFICADO', label: 'Certificado' },
  { key: 'OTRO', label: 'Otro' },
]

// es-ES: es-PA formatea MM/DD. Las fechas de zarpe/ETA se guardan a mediodía UTC
// o medianoche UTC; se muestran en UTC para que no se corran un día en Panamá.
export const fmtDate = (d?: string | Date | null) =>
  d ? new Date(d).toLocaleDateString('es-ES', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' }) : '—'
export const fmtDateTime = (d?: string | Date | null) =>
  d ? new Date(d).toLocaleString('es-ES', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—'
export const fmtNum = (n?: number | null, dec = 2) =>
  n == null ? '—' : n.toLocaleString('es-PA', { maximumFractionDigits: dec })
export const fmtMoney = (n?: number | null) =>
  !n ? '—' : '$' + n.toLocaleString('es-PA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
export const toInputDate = (d?: string | Date | null) => (d ? new Date(d).toISOString().slice(0, 10) : '')

export function StatusChip({ status, size = 'small' }: { status?: string | null; size?: 'small' | 'medium' }) {
  const s = statusOf(status)
  return (
    <Chip
      size={size}
      label={s.label}
      sx={{ bgcolor: `${s.color}1A`, color: s.color, fontWeight: 800, border: `1px solid ${s.color}40`, height: size === 'small' ? 24 : 30 }}
    />
  )
}

/** Días que faltan (o pasaron) para la ETA, en palabras. */
export function etaHint(eta?: string | null, status?: string | null) {
  if (!eta || ['ARRIVED', 'CUSTOMS', 'RELEASED', 'DELIVERED'].includes(status ?? '')) return null
  const days = Math.round((new Date(eta).getTime() - Date.now()) / 86400000)
  if (days > 1) return `llega en ${days} días`
  if (days === 1) return 'llega mañana'
  if (days === 0) return 'llega hoy'
  return `ETA vencida hace ${-days} día${days === -1 ? '' : 's'}`
}

/** Avance del viaje entre 0 y 1: por estado, y en tránsito por fechas. */
export function voyageProgress(c: { status: string; departureDate?: string | null; eta?: string | null }) {
  if (['ARRIVED', 'CUSTOMS', 'RELEASED', 'DELIVERED'].includes(c.status)) return 1
  if (c.status === 'BOOKED') return 0
  if (c.status === 'LOADED') return 0.04
  const a = c.departureDate ? new Date(c.departureDate).getTime() : NaN
  const b = c.eta ? new Date(c.eta).getTime() : NaN
  if (!Number.isFinite(a) || !Number.isFinite(b) || b <= a) return 0.5
  return Math.min(0.95, Math.max(0.05, (Date.now() - a) / (b - a)))
}

// ── Ruta estilo naviera: Origen ──── buque ····· Destino ─────────────────────

export function RouteCard({ c }: { c: any }) {
  const p = voyageProgress(c)
  const arrived = p >= 1
  const done = '#1D4ED8'
  const Node = ({ active, children }: { active: boolean; children: React.ReactNode }) => (
    <Box sx={{
      width: 52, height: 52, borderRadius: '50%', display: 'grid', placeItems: 'center', flexShrink: 0,
      bgcolor: active ? done : 'var(--hover-soft)', color: active ? '#fff' : 'text.secondary',
      border: active ? 'none' : '2px solid var(--border-mid)',
    }}>
      {children}
    </Box>
  )
  return (
    <Box>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0 }}>
        <Node active={p > 0}><DirectionsBoat /></Node>
        <Box sx={{ flex: 1, position: 'relative', height: 52, mx: 0.5 }}>
          <Box sx={{ position: 'absolute', top: '50%', left: 0, right: 0, borderTop: '3px dotted var(--border-mid)' }} />
          <Box sx={{ position: 'absolute', top: 'calc(50% - 1.5px)', left: 0, width: `${p * 100}%`, height: 3, bgcolor: done, borderRadius: 2, transition: 'width .4s' }} />
          {p > 0 && p < 1 && (
            <Box sx={{
              position: 'absolute', top: '50%', left: `${p * 100}%`, transform: 'translate(-50%,-50%)',
              width: 34, height: 34, borderRadius: '50%', bgcolor: 'background.paper', border: `2px solid ${done}`,
              display: 'grid', placeItems: 'center', color: done, boxShadow: '0 2px 8px rgba(0,0,0,.12)',
            }}>
              <DirectionsBoat sx={{ fontSize: 18 }} />
            </Box>
          )}
        </Box>
        <Node active={arrived}><Anchor /></Node>
      </Box>

      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: { xs: 2.5, sm: 4 }, mt: 2 }}>
        <Box>
          <Typography sx={{ fontSize: '0.78rem', color: 'text.secondary', fontWeight: 700, letterSpacing: '0.04em' }}>ORIGEN · PUERTO DE CARGA</Typography>
          <Typography sx={{ fontWeight: 800, fontSize: '1.05rem', mt: 0.5, display: 'flex', gap: 0.75, alignItems: 'center' }}>
            <Anchor sx={{ fontSize: 18, color: 'text.secondary' }} /> {c.portOfLoading || 'Por confirmar'}
          </Typography>
          <DateBox label="Zarpe (ETD)" value={fmtDate(c.departureDate)} />
          {(c.vessel || c.voyage) && (
            <Typography sx={{ mt: 1.25, fontSize: '0.9rem', display: 'flex', gap: 0.75, alignItems: 'center' }}>
              <DirectionsBoat sx={{ fontSize: 18, color: 'text.secondary' }} />
              <strong>{c.vessel || '—'}</strong>
              {c.voyage && <Box component="span" sx={{ color: 'text.secondary' }}>· Viaje {c.voyage}</Box>}
            </Typography>
          )}
        </Box>
        <Box sx={{ textAlign: { xs: 'left', sm: 'right' } }}>
          <Typography sx={{ fontSize: '0.78rem', color: 'text.secondary', fontWeight: 700, letterSpacing: '0.04em' }}>DESTINO · PUERTO DE DESCARGA</Typography>
          <Typography sx={{ fontWeight: 800, fontSize: '1.05rem', mt: 0.5, display: 'flex', gap: 0.75, alignItems: 'center', justifyContent: { xs: 'flex-start', sm: 'flex-end' } }}>
            <Anchor sx={{ fontSize: 18, color: 'text.secondary' }} /> {c.portOfDischarge || 'Por confirmar'}
          </Typography>
          <Box sx={{ display: 'flex', justifyContent: { xs: 'flex-start', sm: 'flex-end' } }}>
            {c.arrivedAt
              ? <DateBox label="Arribo (ATA)" value={fmtDate(c.arrivedAt)} sub={`ETA ${fmtDate(c.eta)}`} />
              : <DateBox label="Llegada estimada (ETA)" value={fmtDate(c.eta)} sub={etaHint(c.eta, c.status) ?? undefined} highlight />}
          </Box>
        </Box>
      </Box>
    </Box>
  )
}

function DateBox({ label, value, sub, highlight }: { label: string; value: string; sub?: string; highlight?: boolean }) {
  return (
    <Box sx={{
      display: 'inline-flex', gap: 1, alignItems: 'center', mt: 1.25, px: 1.5, py: 1, borderRadius: '10px',
      bgcolor: highlight ? '#FEF3C7' : 'var(--hover-soft)', color: highlight ? '#78350F' : 'text.primary',
    }}>
      <Schedule sx={{ fontSize: 20, opacity: 0.8 }} />
      <Box sx={{ textAlign: 'left' }}>
        <Typography sx={{ fontWeight: 800, fontSize: '0.98rem', lineHeight: 1.2 }}>{value}</Typography>
        <Typography sx={{ fontSize: '0.74rem', opacity: 0.85 }}>{label}{sub && ` · ${sub}`}</Typography>
      </Box>
    </Box>
  )
}

// ── Formulario crear / editar ────────────────────────────────────────────────

interface ClientOption { key: string; label: string; companyId: string | null; userId: string | null }

const EMPTY = {
  blNumber: '', clientKey: '', status: 'IN_TRANSIT' as ClientContainerStatus, containerNumber: '', containerType: '',
  sealNumber: '', shippingLine: '', bookingNumber: '', vessel: '', voyage: '', portOfLoading: '', portOfDischarge: '',
  departureDate: '', eta: '', totalCbm: '', cargoAmount: '', totalWeight: '', notes: '',
}

export function ContainerFormDialog({ open, onClose, onSaved, initial }: {
  open: boolean
  onClose: () => void
  onSaved: (id: string) => void
  initial?: any | null
}) {
  const [form, setForm] = useState(EMPTY)
  const [clients, setClients] = useState<ClientOption[]>([])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    setError(null)
    setForm(initial ? {
      blNumber: initial.blNumber ?? '',
      clientKey: initial.userId && initial.itemType === 'user' ? `u:${initial.userId}` : initial.companyId ? `c:${initial.companyId}` : '',
      status: initial.status ?? 'IN_TRANSIT',
      containerNumber: initial.containerNumber ?? '', containerType: initial.containerType ?? '', sealNumber: initial.sealNumber ?? '',
      shippingLine: initial.shippingLine ?? '', bookingNumber: initial.bookingNumber ?? '', vessel: initial.vessel ?? '',
      voyage: initial.voyage ?? '', portOfLoading: initial.portOfLoading ?? '', portOfDischarge: initial.portOfDischarge ?? '',
      departureDate: toInputDate(initial.departureDate), eta: toInputDate(initial.eta),
      totalCbm: initial.totalCbm ? String(initial.totalCbm) : '', cargoAmount: initial.cargoAmount ? String(initial.cargoAmount) : '',
      totalWeight: initial.totalWeight != null ? String(initial.totalWeight) : '',
      notes: initial.notes ?? '',
    } : EMPTY)
    fetch('/api/companies/with-users')
      .then(r => (r.ok ? r.json() : []))
      .then((rows: any[]) => setClients(rows.map(r => r.type === 'user'
        ? { key: `u:${r.userId}`, label: `${r.displayLabel}${r.name ? ` (${r.name})` : ''}`, companyId: null, userId: r.userId }
        : { key: `c:${r.id}`, label: `${r.company_id ? `${r.company_id} — ` : ''}${r.name}`, companyId: r.id, userId: null })))
      .catch(() => setClients([]))
  }, [open, initial])

  const set = (k: keyof typeof EMPTY) => (e: any) => setForm(f => ({ ...f, [k]: e.target.value }))
  const client = clients.find(c => c.key === form.clientKey) ?? null

  const save = async () => {
    setSaving(true)
    setError(null)
    try {
      const body = {
        ...form,
        companyId: client?.companyId ?? null,
        userId: client?.userId ?? null,
        // Mediodía UTC: la fecha no se corre de día en ninguna zona horaria.
        departureDate: form.departureDate ? `${form.departureDate}T12:00:00Z` : '',
        eta: form.eta ? `${form.eta}T12:00:00Z` : '',
        totalCbm: form.totalCbm || 0,
        cargoAmount: form.cargoAmount || 0,
        totalWeight: form.totalWeight === '' ? null : form.totalWeight,
      }
      delete (body as any).clientKey
      if (initial) {
        // El cliente se conserva si el selector aún no cargó la opción.
        if (!client) { delete (body as any).companyId; delete (body as any).userId }
      }
      const r = await fetch(initial ? `/api/client-containers/${initial.id}` : '/api/client-containers', {
        method: initial ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const data = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(data.error || 'No se pudo guardar')
      onSaved(data.id ?? initial?.id)
    } catch (e: any) {
      setError(e.message)
    } finally {
      setSaving(false)
    }
  }

  const valid = form.blNumber.trim() && (form.clientKey || initial) && form.departureDate && form.eta

  return (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle sx={{ fontWeight: 800 }}>{initial ? `Editar contenedor ${initial.blNumber}` : 'Nuevo contenedor de cliente'}</DialogTitle>
      <DialogContent dividers>
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
        <Section title="Cliente y documento">
          <Grid container spacing={2}>
            <Grid item xs={12} md={7}>
              <Autocomplete
                options={clients}
                value={client}
                onChange={(_, v) => setForm(f => ({ ...f, clientKey: v?.key ?? '' }))}
                getOptionLabel={o => o.label}
                isOptionEqualToValue={(a, b) => a.key === b.key}
                renderInput={p => <TextField {...p} label="Cliente *" placeholder="Empresa o casillero" helperText={initial && !client ? `Actual: ${initial.company?.name ?? initial.clientName ?? '—'}` : undefined} />}
              />
            </Grid>
            <Grid item xs={12} md={5}><TextField fullWidth label="BL *" value={form.blNumber} onChange={set('blNumber')} /></Grid>
            <Grid item xs={6} md={4}><TextField fullWidth label="Booking" value={form.bookingNumber} onChange={set('bookingNumber')} /></Grid>
            <Grid item xs={6} md={4}>
              <TextField select fullWidth label="Estado" value={form.status} onChange={set('status')}>
                {STATUSES.map(s => <MenuItem key={s.key} value={s.key}>{s.label}</MenuItem>)}
              </TextField>
            </Grid>
          </Grid>
        </Section>

        <Section title="Contenedor">
          <Grid container spacing={2}>
            <Grid item xs={12} md={4}><TextField fullWidth label="N.º de contenedor" placeholder="MSKU1234567" value={form.containerNumber} onChange={set('containerNumber')} /></Grid>
            <Grid item xs={6} md={4}>
              <TextField select fullWidth label="Tipo" value={form.containerType} onChange={set('containerType')}>
                <MenuItem value="">—</MenuItem>
                {CONTAINER_TYPES.map(t => <MenuItem key={t} value={t}>{t}</MenuItem>)}
              </TextField>
            </Grid>
            <Grid item xs={6} md={4}><TextField fullWidth label="Sello" value={form.sealNumber} onChange={set('sealNumber')} /></Grid>
          </Grid>
        </Section>

        <Section title="Ruta y buque">
          <Grid container spacing={2}>
            <Grid item xs={12} md={6}><TextField fullWidth label="Puerto de carga (origen)" placeholder="Ningbo, CN" value={form.portOfLoading} onChange={set('portOfLoading')} /></Grid>
            <Grid item xs={12} md={6}><TextField fullWidth label="Puerto de descarga (destino)" placeholder="Balboa, PA" value={form.portOfDischarge} onChange={set('portOfDischarge')} /></Grid>
            <Grid item xs={12} md={4}><TextField fullWidth label="Naviera" placeholder="MAERSK" value={form.shippingLine} onChange={set('shippingLine')} /></Grid>
            <Grid item xs={8} md={5}><TextField fullWidth label="Buque" value={form.vessel} onChange={set('vessel')} /></Grid>
            <Grid item xs={4} md={3}><TextField fullWidth label="Viaje" value={form.voyage} onChange={set('voyage')} /></Grid>
            <Grid item xs={6}><TextField fullWidth type="date" label="Zarpe (ETD) *" InputLabelProps={{ shrink: true }} value={form.departureDate} onChange={set('departureDate')} /></Grid>
            <Grid item xs={6}><TextField fullWidth type="date" label="Llegada (ETA) *" InputLabelProps={{ shrink: true }} value={form.eta} onChange={set('eta')} /></Grid>
          </Grid>
        </Section>

        <Section title="Carga">
          <Grid container spacing={2}>
            <Grid item xs={6} md={3}><TextField fullWidth type="number" label="CBM" value={form.totalCbm} onChange={set('totalCbm')} InputProps={{ endAdornment: <InputAdornment position="end">m³</InputAdornment> }} /></Grid>
            <Grid item xs={6} md={3}><TextField fullWidth type="number" label="Monto de la carga" value={form.cargoAmount} onChange={set('cargoAmount')} InputProps={{ startAdornment: <InputAdornment position="start">$</InputAdornment> }} /></Grid>
            <Grid item xs={6} md={3}><TextField fullWidth type="number" label="Peso total (BL)" value={form.totalWeight} onChange={set('totalWeight')} InputProps={{ endAdornment: <InputAdornment position="end">kg</InputAdornment> }} /></Grid>
            <Grid item xs={12}><TextField fullWidth multiline minRows={3} label="Notas / descripción de la carga" value={form.notes} onChange={set('notes')} helperText="El cliente ve estas notas." /></Grid>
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
          {saving ? 'Guardando…' : initial ? 'Guardar cambios' : 'Crear contenedor'}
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
