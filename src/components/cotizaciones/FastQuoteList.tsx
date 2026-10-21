'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import {
  Box, Typography, Card, CardContent, Chip, IconButton, Button,
  Menu, MenuItem, Tooltip, CircularProgress, TextField, InputAdornment,
  Select, FormControl, InputLabel, Table, TableHead, TableRow,
  TableCell, TableBody, Paper, Badge,
} from '@mui/material'
import {
  Add, MoreVert, PictureAsPdf, Edit, Delete, Search,
  CheckCircle, Cancel, SendOutlined, HourglassEmpty, FlashOn,
  AccessTime, WarningAmber, StickyNote2, ContentCopy,
} from '@mui/icons-material'
import { NotasSeguimientoDialog } from '@/components/cotizaciones/NotasSeguimiento'

// ── Status config ─────────────────────────────────────────────────────────────
type StatusStyle = { label: string; fg: string; bg: string; border: string }

const STATUS_CONFIG: Record<string, StatusStyle> = {
  DRAFT:     { label: 'Borrador',  fg: '#B45309', bg: '#FEF3C7', border: '#FCD34D' },
  SENT:      { label: 'Enviada',   fg: '#1D4ED8', bg: '#DBEAFE', border: '#93C5FD' },
  APPROVED:  { label: 'Aprobada',  fg: '#15803D', bg: '#DCFCE7', border: '#86EFAC' },
  REJECTED:  { label: 'Rechazada', fg: '#B91C1C', bg: '#FEE2E2', border: '#FCA5A5' },
  CANCELLED: { label: 'Cancelada', fg: '#4B5563', bg: '#F3F4F6', border: '#D1D5DB' },
}

const FALLBACK_STATUS: Omit<StatusStyle, 'label'> = { fg: '#4B5563', bg: '#F3F4F6', border: '#D1D5DB' }

const statusChipSx = (s?: StatusStyle) => ({
  fontWeight: 700,
  fontSize: '0.72rem',
  color: s?.fg ?? FALLBACK_STATUS.fg,
  backgroundColor: s?.bg ?? FALLBACK_STATUS.bg,
  border: `1px solid ${s?.border ?? FALLBACK_STATUS.border}`,
})

const STATUS_TRANSITIONS: Record<string, string[]> = {
  DRAFT:     ['SENT', 'CANCELLED'],
  SENT:      ['APPROVED', 'REJECTED', 'CANCELLED'],
  APPROVED:  ['CANCELLED'],
  REJECTED:  ['DRAFT'],
  CANCELLED: ['DRAFT'],
}

const fmt = (n: number) =>
  `$ ${n.toLocaleString('en-US', { minimumFractionDigits: 2 })}`

function formatDate(dateStr: string) {
  return new Date(dateStr).toLocaleDateString('es-ES', { day: '2-digit', month: 'short', year: 'numeric' })
}

function getExpiryDate(createdAt: string, validezTarifa: number) {
  const d = new Date(createdAt)
  d.setDate(d.getDate() + (validezTarifa || 10))
  return d
}

function getExpiryInfo(createdAt: string, validezTarifa: number) {
  const expiry = getExpiryDate(createdAt, validezTarifa)
  const now = new Date()
  const diffMs = expiry.getTime() - now.getTime()
  const diffDays = Math.ceil(diffMs / (1000 * 60 * 60 * 24))

  if (diffDays < 0) return { label: `Vencida (${Math.abs(diffDays)}d)`, color: '#DC2626', bg: '#FEF2F2' }
  if (diffDays <= 2) return { label: `${diffDays}d restantes`, color: '#F59E0B', bg: '#FFFBEB' }
  return { label: `${diffDays}d restantes`, color: '#16A34A', bg: '#F0FDF4' }
}

export function FastQuoteList() {
  const router = useRouter()
  const [quotes, setQuotes]             = useState<any[]>([])
  const [loading, setLoading]           = useState(true)
  const [search, setSearch]             = useState('')
  const [filterStatus, setFilterStatus] = useState('ALL')
  const [menuAnchor, setMenuAnchor]     = useState<null | HTMLElement>(null)
  const [activeQuote, setActiveQuote]   = useState<any>(null)
  // Seguimiento: cuántas notas tiene cada fast quote y cuál hilo está abierto
  const [notesCounts, setNotesCounts]   = useState<Record<string, number>>({})
  const [notesQuote, setNotesQuote]     = useState<any>(null)
  const [duplicando, setDuplicando]     = useState(false)

  const loadQuotes = async () => {
    setLoading(true)
    try {
      const res  = await fetch('/api/fast-quotes')
      const data = await res.json()
      setQuotes(Array.isArray(data) ? data : [])
    } catch {
      setQuotes([])
    } finally {
      setLoading(false)
    }
  }

  // Los contadores salen de una sola consulta agrupada, no de pedir el hilo
  // de cada fila.
  const loadNotesCounts = async () => {
    try {
      const res = await fetch('/api/quote-notes/counts?entity=FAST_QUOTE', { cache: 'no-store' })
      setNotesCounts(res.ok ? await res.json() : {})
    } catch {
      setNotesCounts({})
    }
  }

  useEffect(() => { loadQuotes(); loadNotesCounts() }, [])

  const openMenu  = (e: React.MouseEvent<HTMLElement>, q: any) => { setMenuAnchor(e.currentTarget); setActiveQuote(q) }
  const closeMenu = () => { setMenuAnchor(null); setActiveQuote(null) }

  const changeStatus = async (newStatus: string) => {
    if (!activeQuote) return
    await fetch(`/api/fast-quotes/${activeQuote.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: newStatus }),
    })
    closeMenu()
    loadQuotes()
  }

  const deleteQuote = async () => {
    if (!activeQuote) return
    if (!confirm(`¿Cancelar la fast quote ${activeQuote.quoteNumber}? Quedará registrada como cancelada.`)) return
    await fetch(`/api/fast-quotes/${activeQuote.id}`, { method: 'DELETE' })
    closeMenu()
    loadQuotes()
  }

  /**
   * Clona la fast quote y abre la copia para ponerle el cliente, que es lo
   * único que no se copia.
   */
  const duplicarQuote = async () => {
    if (!activeQuote || duplicando) return
    setDuplicando(true)
    try {
      const res = await fetch(`/api/fast-quotes/${activeQuote.id}/duplicate`, { method: 'POST' })
      if (!res.ok) {
        alert((await res.json().catch(() => ({}))).error || 'No se pudo duplicar')
        return
      }
      const copia = await res.json()
      closeMenu()
      router.push(`/dashboard/cotizaciones/fast-quotes/${copia.id}/editar`)
    } finally {
      setDuplicando(false)
    }
  }

  const downloadPDF = (q: any) => { window.open(`/api/fast-quotes/${q.id}/pdf`, '_blank'); closeMenu() }

  // ── Filters ─────────────────────────────────────────────────────────────────
  const filtered = quotes.filter(q => {
    const matchSearch =
      q.quoteNumber.toLowerCase().includes(search.toLowerCase()) ||
      q.cliente.toLowerCase().includes(search.toLowerCase())
    const matchStatus = filterStatus === 'ALL'
      ? q.status !== 'CANCELLED'
      : q.status === filterStatus
    return matchSearch && matchStatus
  })

  // ── Stats ────────────────────────────────────────────────────────────────────
  const counts = {
    DRAFT:    quotes.filter(q => q.status === 'DRAFT').length,
    SENT:     quotes.filter(q => q.status === 'SENT').length,
    APPROVED: quotes.filter(q => q.status === 'APPROVED').length,
    REJECTED: quotes.filter(q => q.status === 'REJECTED').length,
  }

  return (
    <Box>
      {/* ── Stats ── */}
      <Box sx={{ display: 'flex', gap: 2, mb: 3, flexWrap: 'wrap' }}>
        {[
          { label: 'Borradores', count: counts.DRAFT,    icon: <HourglassEmpty sx={{ fontSize: 20 }} />, color: '#B45309', bg: '#FFFBEB' },
          { label: 'Enviadas',   count: counts.SENT,     icon: <SendOutlined   sx={{ fontSize: 20 }} />, color: '#3B82F6', bg: '#EFF6FF' },
          { label: 'Aprobadas',  count: counts.APPROVED, icon: <CheckCircle    sx={{ fontSize: 20 }} />, color: '#16A34A', bg: '#F0FDF4' },
          { label: 'Rechazadas', count: counts.REJECTED, icon: <Cancel         sx={{ fontSize: 20 }} />, color: '#DC2626', bg: '#FEF2F2' },
        ].map(stat => (
          <Card key={stat.label} sx={{ flex: 1, minWidth: 140, borderRadius: 3, border: '1px solid #E5E7EB', boxShadow: 'none', bgcolor: stat.bg }}>
            <CardContent sx={{ p: 2, '&:last-child': { pb: 2 } }}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, color: stat.color }}>
                {stat.icon}
                <Typography variant="h5" sx={{ fontWeight: 800, color: stat.color }}>{stat.count}</Typography>
              </Box>
              <Typography variant="caption" sx={{ color: '#6B7280', fontWeight: 500 }}>{stat.label}</Typography>
            </CardContent>
          </Card>
        ))}
      </Box>

      {/* ── Filters + New button ── */}
      <Box sx={{ display: 'flex', gap: 2, mb: 2, alignItems: 'center', flexWrap: 'wrap' }}>
        <TextField
          size="small"
          placeholder="Buscar por # quote o cliente…"
          value={search}
          onChange={e => setSearch(e.target.value)}
          sx={{ flex: 2, minWidth: 220 }}
          InputProps={{ startAdornment: <InputAdornment position="start"><Search sx={{ fontSize: 18, color: '#9CA3AF' }} /></InputAdornment> }}
        />
        <FormControl size="small" sx={{ minWidth: 140 }}>
          <InputLabel>Estatus</InputLabel>
          <Select value={filterStatus} label="Estatus" onChange={e => setFilterStatus(e.target.value)}>
            <MenuItem value="ALL">Todos</MenuItem>
            {Object.entries(STATUS_CONFIG).map(([k, v]) => <MenuItem key={k} value={k}>{v.label}</MenuItem>)}
          </Select>
        </FormControl>
        <Button
          variant="contained"
          startIcon={<Add />}
          onClick={() => router.push('/dashboard/cotizaciones/nueva-fast-quote')}
          sx={{ bgcolor: '#FACC15', '&:hover': { bgcolor: '#EAB308' }, borderRadius: 2, fontWeight: 700, textTransform: 'none', ml: 'auto' }}
        >
          Nueva Fast Quote
        </Button>
      </Box>

      {/* ── Table ── */}
      {loading ? (
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 8 }}><CircularProgress sx={{ color: '#FACC15' }} /></Box>
      ) : filtered.length === 0 ? (
        <Card sx={{ borderRadius: 3, border: '2px dashed #E5E7EB', boxShadow: 'none', py: 8, textAlign: 'center' }}>
          <FlashOn sx={{ fontSize: 48, color: '#E5E7EB', mb: 1 }} />
          <Typography variant="body1" sx={{ color: '#6B7280', fontWeight: 500 }}>No hay fast quotes</Typography>
          <Typography variant="body2" sx={{ color: '#9CA3AF', mt: 0.5 }}>Crea una nueva fast quote para comenzar</Typography>
        </Card>
      ) : (
        <Paper sx={{ borderRadius: 3, border: '1px solid #E5E7EB', boxShadow: 'none', overflowX: 'auto' }}>
          <Table>
            <TableHead>
              <TableRow sx={{ bgcolor: '#F8FAFC' }}>
                {['# Quote', 'Cliente', 'Asignado a', 'Tipo', 'Total', 'Creada', 'Vencimiento', 'Estatus', 'Notas', ''].map(h => (
                  <TableCell key={h} sx={{ fontWeight: 700, fontSize: '0.78rem', color: '#374151', borderBottom: '1px solid #E5E7EB' }}>{h}</TableCell>
                ))}
              </TableRow>
            </TableHead>
            <TableBody>
              {filtered.map(q => {
                const sc = STATUS_CONFIG[q.status] ?? { label: q.status, ...FALLBACK_STATUS }
                const expiry = getExpiryDate(q.createdAt, q.validezTarifa)
                const expiryInfo = getExpiryInfo(q.createdAt, q.validezTarifa)
                const isActiveQuote = q.status === 'SENT' || q.status === 'DRAFT'
                return (
                  <TableRow key={q.id} sx={{ '&:hover': { bgcolor: 'rgba(10, 10, 10, 0.05)' } }}>
                    <TableCell sx={{ fontFamily: 'monospace', fontWeight: 700, fontSize: '0.8rem', color: '#0A0A0A' }}>
                      {q.quoteNumber}
                    </TableCell>
                    <TableCell sx={{ fontWeight: 600, fontSize: '0.85rem' }}>
                      {q.cliente || (
                        <Typography component="span" variant="caption"
                          sx={{ color: 'warning.main', fontWeight: 700 }}>
                          Falta el cliente
                        </Typography>
                      )}
                    </TableCell>
                    <TableCell sx={{ fontSize: '0.8rem', color: '#6B7280' }}>
                      {q.assignedTo ? q.assignedTo.name : <Typography variant="caption" sx={{ color: '#9CA3AF' }}>—</Typography>}
                    </TableCell>
                    <TableCell>
                      <Chip
                        label={q.tipoEnvio}
                        size="small"
                        sx={{
                          fontWeight: 700, fontSize: '0.7rem',
                          bgcolor: q.tipoEnvio === 'AEREO' ? 'rgba(245,158,11,0.12)' : 'rgba(59,130,246,0.12)',
                          color:   q.tipoEnvio === 'AEREO' ? '#FBBF24'  : '#60A5FA',
                        }}
                      />
                    </TableCell>
                    <TableCell sx={{ fontWeight: 700, fontSize: '0.85rem' }}>{fmt(q.total)}</TableCell>
                    <TableCell sx={{ fontSize: '0.8rem', color: '#6B7280' }}>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                        <AccessTime sx={{ fontSize: 14, color: '#9CA3AF' }} />
                        {formatDate(q.createdAt)}
                      </Box>
                    </TableCell>
                    <TableCell>
                      {isActiveQuote ? (
                        <Chip
                          label={`${formatDate(expiry.toISOString())} · ${expiryInfo.label}`}
                          size="small"
                          icon={expiryInfo.color === '#DC2626' ? <WarningAmber sx={{ fontSize: 14 }} /> : undefined}
                          sx={{
                            fontWeight: 600, fontSize: '0.7rem',
                            bgcolor: expiryInfo.bg, color: expiryInfo.color,
                            '& .MuiChip-icon': { color: expiryInfo.color },
                          }}
                        />
                      ) : (
                        <Typography variant="caption" sx={{ color: '#9CA3AF' }}>—</Typography>
                      )}
                    </TableCell>
                    <TableCell>
                      <Chip label={sc.label} size="small" sx={statusChipSx(sc)} />
                    </TableCell>
                    <TableCell onClick={e => e.stopPropagation()}>
                      <Tooltip title={notesCounts[q.id] ? `${notesCounts[q.id]} nota(s) de seguimiento` : 'Agregar nota de seguimiento'}>
                        <IconButton size="small" onClick={() => setNotesQuote(q)}>
                          <Badge badgeContent={notesCounts[q.id] || 0} color="primary"
                            sx={{ '& .MuiBadge-badge': { fontSize: '0.6rem', height: 16, minWidth: 16 } }}>
                            <StickyNote2 fontSize="small" sx={{ color: notesCounts[q.id] ? '#CA8A04' : '#9CA3AF' }} />
                          </Badge>
                        </IconButton>
                      </Tooltip>
                    </TableCell>
                    <TableCell onClick={e => e.stopPropagation()}>
                      <Tooltip title="Acciones">
                        <IconButton size="small" onClick={e => openMenu(e, q)}>
                          <MoreVert fontSize="small" />
                        </IconButton>
                      </Tooltip>
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </Paper>
      )}

      {/* ── Context menu ── */}
      <Menu anchorEl={menuAnchor} open={Boolean(menuAnchor)} onClose={closeMenu}
        PaperProps={{ sx: { borderRadius: 2, border: '1px solid #0A0A0A', boxShadow: '0 10px 25px -5px rgba(0,0,0,.1)', minWidth: 200 } }}>

        <MenuItem onClick={() => { router.push(`/dashboard/cotizaciones/fast-quotes/${activeQuote?.id}/editar`); closeMenu() }}
          sx={{ fontSize: '0.875rem', py: 1.25 }}>
          <Edit sx={{ mr: 1.5, fontSize: 18, color: '#6B7280' }} /> Editar
        </MenuItem>

        <MenuItem onClick={duplicarQuote} disabled={duplicando} sx={{ fontSize: '0.875rem', py: 1.25 }}>
          <ContentCopy sx={{ mr: 1.5, fontSize: 18, color: '#6B7280' }} />
          {duplicando ? 'Duplicando...' : 'Duplicar'}
        </MenuItem>

        <MenuItem onClick={() => downloadPDF(activeQuote)} sx={{ fontSize: '0.875rem', py: 1.25 }}>
          <PictureAsPdf sx={{ mr: 1.5, fontSize: 18, color: '#FACC15' }} /> Descargar PDF
        </MenuItem>

        <MenuItem onClick={() => { setNotesQuote(activeQuote); closeMenu() }} sx={{ fontSize: '0.875rem', py: 1.25 }}>
          <StickyNote2 sx={{ mr: 1.5, fontSize: 18, color: '#CA8A04' }} /> Notas de seguimiento
        </MenuItem>

        {activeQuote && STATUS_TRANSITIONS[activeQuote.status]?.length > 0 && (
          <Box>
            <Box sx={{ px: 2, py: 0.5 }}><Typography variant="caption" sx={{ color: '#9CA3AF', fontWeight: 600 }}>CAMBIAR ESTATUS</Typography></Box>
            {STATUS_TRANSITIONS[activeQuote.status]?.map(s => (
              <MenuItem key={s} onClick={() => changeStatus(s)} sx={{ fontSize: '0.875rem', py: 1 }}>
                <Chip label={STATUS_CONFIG[s]?.label} size="small" sx={{ mr: 1, ...statusChipSx(STATUS_CONFIG[s]) }} />
                Marcar como {STATUS_CONFIG[s]?.label}
              </MenuItem>
            ))}
          </Box>
        )}

        <Box sx={{ borderTop: '1px solid #0A0A0A', mt: 0.5 }}>
          <MenuItem onClick={deleteQuote} sx={{ fontSize: '0.875rem', py: 1.25, color: '#DC2626' }}>
            <Delete sx={{ mr: 1.5, fontSize: 18 }} /> Eliminar
          </MenuItem>
        </Box>
      </Menu>

      <NotasSeguimientoDialog
        open={Boolean(notesQuote)}
        onClose={() => setNotesQuote(null)}
        entity="FAST_QUOTE"
        entityId={notesQuote?.id ?? null}
        titulo={notesQuote ? `${notesQuote.quoteNumber} — ${notesQuote.cliente}` : undefined}
        onCountChange={(id, count) => setNotesCounts(prev => ({ ...prev, [id]: count }))}
      />
    </Box>
  )
}
