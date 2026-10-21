'use client'

import { useState, useEffect, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import {
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControl,
  Grid,
  InputLabel,
  MenuItem,
  Select,
  TextField,
  Tooltip,
  Typography,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Alert,
  Paper,
} from '@mui/material'
import { Search, Refresh, Add, Edit, DeleteOutline, StickyNote2 } from '@mui/icons-material'
import IconButton from '@mui/material/IconButton'

interface GlobalContainer {
  id: string
  source: 'MBL' | 'MANUAL'
  method: string
  reference: string
  client: string | null
  containerNumber: string | null
  containerType: string | null
  carrier: string | null
  vessel: string | null
  voyage: string | null
  pol: string | null
  pod: string | null
  casillero: string | null
  etd: string | null
  eta: string | null
  status: string | null
  bookingsCount: number
  totalCbm: number | null
  totalWeight: number | null
  notes: string | null
  detailUrl: string | null
  createdAt: string
}

interface Stats {
  total: number
  inTransit: number
  arriving7: number
  arrived: number
  noEta: number
}

// Métodos para contenedores manuales (los MBL usan method='MBL').
const METHODS = ['FCL', 'PBOX', 'LCL', 'LCL_PROPIO', 'OTRO']
const METHOD_LABELS: Record<string, string> = {
  MBL: 'MBL', FCL: 'FCL', PBOX: 'PBOX', LCL: 'LCL', LCL_PROPIO: 'LCL Propio', OTRO: 'Otro',
}
const METHOD_COLORS: Record<string, string> = {
  MBL: '#0EA5E9', FCL: '#06B6D4', PBOX: '#8B5CF6', LCL: '#F59E0B', LCL_PROPIO: '#EC4899', OTRO: '#6B7280',
}

// Navieras frecuentes (sugerencias en el formulario).
const CARRIERS = ['COSCO', 'OOCL', 'MAERSK', 'MSC', 'HMM', 'CMA', 'EVERGREEN', 'YANGMING', 'ONE', 'HAPAG-LLOYD', 'ZIM', 'PIL']

// Estados de seguimiento.
const STATUSES = ['PENDIENTE', 'EN_TRANSITO', 'ARRIBADO', 'LIBERADO', 'COMPLETADO']
const STATUS_LABELS: Record<string, string> = {
  PENDIENTE: 'Pendiente', EN_TRANSITO: 'En tránsito', ARRIBADO: 'Arribado',
  LIBERADO: 'Liberado', COMPLETADO: 'Completado',
  // estados del LclContainer (MBL):
  OPEN: 'Abierto', LOADING: 'En Carga', CLOSED: 'Cerrado', IN_TRANSIT: 'En Tránsito',
  ARRIVED: 'Llegó', COMPLETED: 'Completado',
}
const STATUS_COLORS: Record<string, 'default' | 'warning' | 'info' | 'primary' | 'success' | 'secondary'> = {
  PENDIENTE: 'warning', EN_TRANSITO: 'primary', ARRIBADO: 'secondary', LIBERADO: 'info', COMPLETADO: 'success',
  OPEN: 'default', LOADING: 'warning', CLOSED: 'info', IN_TRANSIT: 'primary', ARRIVED: 'secondary', COMPLETED: 'success',
}

const DAY = 86_400_000

// Semáforo: días restantes hasta ETA → color + etiqueta
function etaSemaforo(eta: string | null): { days: number | null; color: string; label: string } {
  if (!eta) return { days: null, color: '#6B7280', label: 'Sin ETA' }
  const days = Math.ceil((new Date(eta).getTime() - Date.now()) / DAY)
  if (days < 0) return { days, color: 'text.secondary', label: 'Arribó' }
  if (days <= 3) return { days, color: '#EF4444', label: `${days}d` }
  if (days <= 7) return { days, color: '#F97316', label: `${days}d` }
  if (days <= 30) return { days, color: '#EAB308', label: `${days}d` }
  return { days, color: '#9CA3AF', label: `${days}d` }
}

type FormState = {
  method: string; clientCargo: string; bl: string; carrier: string; containerNumber: string;
  vessel: string; voyage: string; pol: string; pod: string; casillero: string; cbm: string;
  etd: string; eta: string; status: string; notes: string
}

const EMPTY_FORM: FormState = {
  method: 'FCL', clientCargo: '', bl: '', carrier: '', containerNumber: '',
  vessel: '', voyage: '', pol: '', pod: '', casillero: '', cbm: '',
  etd: '', eta: '', status: 'PENDIENTE', notes: '',
}

const toInputDate = (s: string | null) => (s ? new Date(s).toISOString().slice(0, 10) : '')

export function ContainersGlobalList() {
  const router = useRouter()
  const [containers, setContainers] = useState<GlobalContainer[]>([])
  const [stats, setStats] = useState<Stats>({ total: 0, inTransit: 0, arriving7: 0, arrived: 0, noEta: 0 })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [search, setSearch] = useState('')
  const [methodFilter, setMethodFilter] = useState('')
  const [podFilter, setPodFilter] = useState('')

  // Dialog alta/edición de contenedor manual
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [form, setForm] = useState<FormState>(EMPTY_FORM)
  const [saving, setSaving] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const params = new URLSearchParams()
      if (search) params.set('search', search)
      if (methodFilter) params.set('method', methodFilter)
      if (podFilter) params.set('pod', podFilter)
      const res = await fetch(`/api/freight/containers-global?${params}`)
      if (!res.ok) throw new Error('Error cargando contenedores')
      const data = await res.json()
      setContainers(data.containers || [])
      setStats(data.stats || { total: 0, inTransit: 0, arriving7: 0, arrived: 0, noEta: 0 })
    } catch (err: any) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }, [search, methodFilter, podFilter])

  useEffect(() => { load() }, [load])

  const fmtDate = (s: string | null) => s ? new Date(s).toLocaleDateString('es-PA') : '—'

  const openNew = () => { setEditingId(null); setForm(EMPTY_FORM); setDialogOpen(true) }

  const openEdit = (c: GlobalContainer) => {
    setEditingId(c.id)
    setForm({
      method: c.method || 'FCL',
      clientCargo: c.client || '',
      bl: c.reference || '',
      carrier: c.carrier || '',
      containerNumber: c.containerNumber || '',
      vessel: c.vessel || '',
      voyage: c.voyage || '',
      pol: c.pol || '',
      pod: c.pod || '',
      casillero: c.casillero || '',
      cbm: c.totalCbm != null ? String(c.totalCbm) : '',
      etd: toInputDate(c.etd),
      eta: toInputDate(c.eta),
      status: c.status || 'PENDIENTE',
      notes: c.notes || '',
    })
    setDialogOpen(true)
  }

  const save = async () => {
    if (!form.clientCargo.trim()) { setError('Cliente y carga es obligatorio'); return }
    setSaving(true)
    setError('')
    try {
      const url = editingId
        ? `/api/freight/tracked-containers/${editingId}`
        : '/api/freight/tracked-containers'
      const res = await fetch(url, {
        method: editingId ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      })
      if (!res.ok) { const e = await res.json().catch(() => ({})); throw new Error(e.error || 'Error al guardar') }
      setDialogOpen(false)
      await load()
    } catch (err: any) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  const remove = async (id: string) => {
    if (!confirm('¿Eliminar este contenedor del tablero?')) return
    const res = await fetch(`/api/freight/tracked-containers/${id}`, { method: 'DELETE' })
    if (res.ok) await load()
  }

  const setF = (k: keyof FormState, v: string) => setForm(p => ({ ...p, [k]: v }))

  const statCards = [
    { key: 'total', label: 'Contenedores', color: '#3B82F6', value: stats.total },
    { key: 'inTransit', label: 'En tránsito', color: '#8B5CF6', value: stats.inTransit },
    { key: 'arriving7', label: 'Llegan ≤7 días', color: '#F97316', value: stats.arriving7 },
    { key: 'arrived', label: 'Arribados', color: '#10B981', value: stats.arrived },
    { key: 'noEta', label: 'Sin ETA', color: '#6B7280', value: stats.noEta },
  ]

  return (
    <Box>
      {/* Stats */}
      <Grid container spacing={2} sx={{ mb: 3 }}>
        {statCards.map(({ key, label, color, value }) => (
          <Grid item xs={6} sm={4} md={2.4} key={key}>
            <Card sx={{ borderTop: `3px solid ${color}` }}>
              <CardContent sx={{ p: 2, '&:last-child': { pb: 2 } }}>
                <Typography variant="h4" fontWeight={700} sx={{ color }}>{value}</Typography>
                <Typography variant="caption" color="text.secondary">{label}</Typography>
              </CardContent>
            </Card>
          </Grid>
        ))}
      </Grid>

      {/* Controls */}
      <Paper sx={{ p: 2, mb: 2, border: '1px solid #E5E7EB' }}>
        <Grid container spacing={2} alignItems="center">
          <Grid item xs={12} sm={4}>
            <TextField
              size="small" fullWidth placeholder="Buscar cliente, BL, contenedor, naviera…"
              value={search} onChange={e => setSearch(e.target.value)}
              InputProps={{ startAdornment: <Search sx={{ color: '#9CA3AF', mr: 1 }} /> }}
            />
          </Grid>
          <Grid item xs={6} sm={2}>
            <FormControl fullWidth size="small">
              <InputLabel>Método</InputLabel>
              <Select value={methodFilter} label="Método" onChange={e => setMethodFilter(e.target.value)}>
                <MenuItem value="">Todos</MenuItem>
                <MenuItem value="MBL">MBL</MenuItem>
                {METHODS.map(m => <MenuItem key={m} value={m}>{METHOD_LABELS[m]}</MenuItem>)}
              </Select>
            </FormControl>
          </Grid>
          <Grid item xs={6} sm={2.5}>
            <TextField
              size="small" fullWidth label="POD (destino)"
              value={podFilter} onChange={e => setPodFilter(e.target.value)}
              placeholder="Colon, Balboa…"
            />
          </Grid>
          <Grid item xs={12} sm="auto" sx={{ ml: 'auto', display: 'flex', gap: 1 }}>
            <Tooltip title="Recargar">
              <IconButton onClick={load}><Refresh /></IconButton>
            </Tooltip>
            <Button
              variant="contained" startIcon={<Add />} onClick={openNew}
              sx={{ bgcolor: '#FACC15', color: '#0A0A0A', '&:hover': { bgcolor: '#EAB308' }, textTransform: 'none', fontWeight: 700, borderRadius: 2, whiteSpace: 'nowrap' }}
            >
              Agregar contenedor
            </Button>
          </Grid>
        </Grid>
      </Paper>

      {error && <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError('')}>{error}</Alert>}

      {loading ? (
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 6 }}>
          <CircularProgress sx={{ color: '#CA8A04' }} />
        </Box>
      ) : (
        <TableContainer component={Paper} sx={{ border: '1px solid #E5E7EB' }}>
          <Table size="small">
            <TableHead sx={{ bgcolor: '#F8FAFC' }}>
              <TableRow>
                <TableCell><strong>Método</strong></TableCell>
                <TableCell><strong>Cliente y Carga</strong></TableCell>
                <TableCell><strong>BL / Ref</strong></TableCell>
                <TableCell><strong>Contenedor</strong></TableCell>
                <TableCell><strong>Naviera / Vessel</strong></TableCell>
                <TableCell><strong>Ruta</strong></TableCell>
                <TableCell sx={{ whiteSpace: 'nowrap' }}><strong>ETD</strong></TableCell>
                <TableCell sx={{ whiteSpace: 'nowrap' }}><strong>ETA</strong></TableCell>
                <TableCell align="center"><strong>Llegada</strong></TableCell>
                <TableCell><strong>Estado</strong></TableCell>
                <TableCell><strong>Notas</strong></TableCell>
                <TableCell align="center"><strong></strong></TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {containers.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={12} align="center" sx={{ py: 4, color: '#9CA3AF' }}>
                    No hay contenedores. Usa “Agregar contenedor” para empezar tu tablero.
                  </TableCell>
                </TableRow>
              ) : containers.map(c => {
                const sem = etaSemaforo(c.eta)
                const isManual = c.source === 'MANUAL'
                return (
                  <TableRow key={`${c.source}-${c.id}`} hover>
                    <TableCell>
                      <Chip
                        label={METHOD_LABELS[c.method] || c.method}
                        size="small"
                        sx={{ fontWeight: 700, bgcolor: METHOD_COLORS[c.method] || '#6B7280', color: '#fff' }}
                      />
                    </TableCell>
                    <TableCell sx={{ maxWidth: 200 }}>
                      <Typography variant="body2" sx={{ fontWeight: 600 }}>
                        {c.client || (c.bookingsCount ? `${c.bookingsCount} HBL` : '—')}
                      </Typography>
                      {c.casillero && (
                        <Typography variant="caption" color="text.secondary">Casillero {c.casillero}</Typography>
                      )}
                    </TableCell>
                    <TableCell>
                      {c.detailUrl ? (
                        <Typography
                          variant="body2" fontWeight={700} color="#CA8A04"
                          sx={{ cursor: 'pointer' }} onClick={() => router.push(c.detailUrl!)}
                        >
                          {c.reference}
                        </Typography>
                      ) : (
                        <Typography variant="body2" fontWeight={600}>{c.reference}</Typography>
                      )}
                    </TableCell>
                    <TableCell sx={{ whiteSpace: 'nowrap' }}>
                      {c.containerNumber || '—'}
                      {c.containerType ? <Typography variant="caption" color="text.secondary" display="block">{c.containerType}</Typography> : null}
                    </TableCell>
                    <TableCell>
                      {c.carrier || (c.vessel ? `${c.vessel}${c.voyage ? ` / ${c.voyage}` : ''}` : '—')}
                    </TableCell>
                    <TableCell sx={{ whiteSpace: 'nowrap' }}>
                      {c.pol || c.pod ? `${c.pol || '?'} → ${c.pod || '?'}` : '—'}
                    </TableCell>
                    <TableCell sx={{ whiteSpace: 'nowrap' }}>{fmtDate(c.etd)}</TableCell>
                    <TableCell sx={{ whiteSpace: 'nowrap' }}>{fmtDate(c.eta)}</TableCell>
                    <TableCell align="center">
                      <Tooltip title={c.eta ? `ETA: ${fmtDate(c.eta)}` : 'Sin ETA registrada'}>
                        <Chip label={sem.label} size="small"
                          sx={{ bgcolor: sem.color, color: '#fff', fontWeight: 700, minWidth: 56 }} />
                      </Tooltip>
                    </TableCell>
                    <TableCell>
                      {c.status
                        ? <Chip label={STATUS_LABELS[c.status] || c.status} size="small" color={STATUS_COLORS[c.status] || 'default'} />
                        : '—'}
                    </TableCell>
                    <TableCell sx={{ maxWidth: 220 }}>
                      {c.notes ? (
                        <Tooltip title={c.notes}>
                          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                            <StickyNote2 sx={{ fontSize: 15, color: '#F59E0B' }} />
                            <Typography variant="caption" sx={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 180 }}>
                              {c.notes}
                            </Typography>
                          </Box>
                        </Tooltip>
                      ) : <Typography variant="caption" color="text.secondary">—</Typography>}
                    </TableCell>
                    <TableCell align="center" sx={{ whiteSpace: 'nowrap' }}>
                      {isManual ? (
                        <>
                          <Tooltip title="Editar / notas">
                            <IconButton size="small" onClick={() => openEdit(c)}><Edit sx={{ fontSize: 16 }} /></IconButton>
                          </Tooltip>
                          <Tooltip title="Eliminar">
                            <IconButton size="small" color="error" onClick={() => remove(c.id)}><DeleteOutline sx={{ fontSize: 16 }} /></IconButton>
                          </Tooltip>
                        </>
                      ) : (
                        <Tooltip title="Abrir MBL">
                          <IconButton size="small" onClick={() => c.detailUrl && router.push(c.detailUrl)}><Edit sx={{ fontSize: 16, color: '#9CA3AF' }} /></IconButton>
                        </Tooltip>
                      )}
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </TableContainer>
      )}

      {/* Dialog alta / edición */}
      <Dialog open={dialogOpen} onClose={() => setDialogOpen(false)} maxWidth="md" fullWidth>
        <DialogTitle sx={{ fontWeight: 700 }}>
          {editingId ? 'Editar contenedor' : 'Agregar contenedor'}
        </DialogTitle>
        <DialogContent sx={{ pt: '16px !important' }}>
          <Grid container spacing={2}>
            <Grid item xs={6} sm={3}>
              <FormControl fullWidth size="small">
                <InputLabel>Método</InputLabel>
                <Select value={form.method} label="Método" onChange={e => setF('method', e.target.value)}>
                  {METHODS.map(m => <MenuItem key={m} value={m}>{METHOD_LABELS[m]}</MenuItem>)}
                </Select>
              </FormControl>
            </Grid>
            <Grid item xs={6} sm={9}>
              <TextField size="small" fullWidth label="Cliente y carga *" value={form.clientCargo}
                onChange={e => setF('clientCargo', e.target.value)} placeholder="VALDAI, Colchon" />
            </Grid>
            <Grid item xs={12} sm={4}>
              <TextField size="small" fullWidth label="BL / Booking" value={form.bl}
                onChange={e => setF('bl', e.target.value)} />
            </Grid>
            <Grid item xs={12} sm={4}>
              <FormControl fullWidth size="small">
                <InputLabel>Naviera</InputLabel>
                <Select value={form.carrier} label="Naviera" onChange={e => setF('carrier', e.target.value)}>
                  <MenuItem value=""><em>—</em></MenuItem>
                  {CARRIERS.map(c => <MenuItem key={c} value={c}>{c}</MenuItem>)}
                </Select>
              </FormControl>
            </Grid>
            <Grid item xs={12} sm={4}>
              <TextField size="small" fullWidth label="Contenedor (CT)" value={form.containerNumber}
                onChange={e => setF('containerNumber', e.target.value)} placeholder="CMAU8929814" />
            </Grid>
            <Grid item xs={6} sm={4}>
              <TextField size="small" fullWidth label="Vessel" value={form.vessel}
                onChange={e => setF('vessel', e.target.value)} />
            </Grid>
            <Grid item xs={6} sm={2}>
              <TextField size="small" fullWidth label="Viaje" value={form.voyage}
                onChange={e => setF('voyage', e.target.value)} />
            </Grid>
            <Grid item xs={6} sm={3}>
              <TextField size="small" fullWidth label="Casillero N°" value={form.casillero}
                onChange={e => setF('casillero', e.target.value)} />
            </Grid>
            <Grid item xs={6} sm={3}>
              <TextField size="small" fullWidth label="CBM" type="number" value={form.cbm}
                onChange={e => setF('cbm', e.target.value)} />
            </Grid>
            <Grid item xs={6} sm={6}>
              <TextField size="small" fullWidth label="Origen (POL)" value={form.pol}
                onChange={e => setF('pol', e.target.value)} placeholder="Qingdao" />
            </Grid>
            <Grid item xs={6} sm={6}>
              <TextField size="small" fullWidth label="Destino / Puertos (POD)" value={form.pod}
                onChange={e => setF('pod', e.target.value)} placeholder="MIT-Colon" />
            </Grid>
            <Grid item xs={6} sm={3}>
              <TextField size="small" fullWidth label="ETD" type="date" InputLabelProps={{ shrink: true }}
                value={form.etd} onChange={e => setF('etd', e.target.value)} />
            </Grid>
            <Grid item xs={6} sm={3}>
              <TextField size="small" fullWidth label="ETA" type="date" InputLabelProps={{ shrink: true }}
                value={form.eta} onChange={e => setF('eta', e.target.value)} />
            </Grid>
            <Grid item xs={12} sm={6}>
              <FormControl fullWidth size="small">
                <InputLabel>Estado / Seguimiento</InputLabel>
                <Select value={form.status} label="Estado / Seguimiento" onChange={e => setF('status', e.target.value)}>
                  {STATUSES.map(s => <MenuItem key={s} value={s}>{STATUS_LABELS[s]}</MenuItem>)}
                </Select>
              </FormControl>
            </Grid>
            <Grid item xs={12}>
              <TextField size="small" fullWidth multiline minRows={2} label="Notas / seguimiento"
                value={form.notes} onChange={e => setF('notes', e.target.value)}
                placeholder="Pendiente liberar B/L, falta pago de flete, etc." />
            </Grid>
          </Grid>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2.5 }}>
          <Button onClick={() => setDialogOpen(false)} sx={{ textTransform: 'none' }}>Cancelar</Button>
          <Button onClick={save} variant="contained" disabled={saving || !form.clientCargo.trim()}
            sx={{ bgcolor: '#FACC15', color: '#0A0A0A', '&:hover': { bgcolor: '#EAB308' }, textTransform: 'none', fontWeight: 700, borderRadius: 2 }}>
            {saving ? 'Guardando…' : (editingId ? 'Guardar' : 'Agregar')}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  )
}
