'use client'

import { useState, useEffect, useCallback } from 'react'
import { useSession } from 'next-auth/react'
import {
  Box, Typography, Card, CardContent, Button, Chip, Table, TableBody,
  TableCell, TableContainer, TableHead, TableRow, Alert, CircularProgress,
  Dialog, DialogTitle, DialogContent, DialogActions, TextField, IconButton,
  Tooltip, Snackbar,
} from '@mui/material'
import {
  Email, Warning, CheckCircle, Schedule, Edit, Send, Close,
  DirectionsBoat, Add,
} from '@mui/icons-material'

interface Booking {
  id: string
  hblNumber: string
  clientId: string | null
  clientType: string | null
  clientName: string
  clientEmail: string | null
  clientEmails?: string[]
  packages: number | null
  grossWeightKg: number | null
  cbm: number | null
  description: string | null
  status: string
}

interface Container {
  id: string
  kind?: 'MBL' | 'DIRECTO' | 'LCL'
  mblNumber: string
  containerNumber: string | null
  containerType: string | null
  vessel: string | null
  voyage: string | null
  etd: string | null
  eta: string | null
  status: string
  bookings: Booking[]
  lastBulletinDate: string | null
  daysSinceLastBulletin: number | null
}

const STATUS_LABELS: Record<string, string> = {
  OPEN: 'Abierto', LOADING: 'Cargando', CLOSED: 'Cerrado',
  IN_TRANSIT: 'En Tránsito', ARRIVED: 'Llegado', COMPLETED: 'Completado',
  BOOKED: 'Reservado', LOADED: 'Cargado en origen', CUSTOMS: 'En Aduana', RELEASED: 'Liberado', DELIVERED: 'Entregado',
}
const STATUS_COLORS: Record<string, string> = {
  OPEN: '#3B82F6', LOADING: '#F59E0B', CLOSED: '#6B7280',
  IN_TRANSIT: '#0066CC', ARRIVED: '#10B981', COMPLETED: '#059669',
  BOOKED: '#64748B', LOADED: '#8B5CF6', CUSTOMS: '#F97316', RELEASED: '#10B981', DELIVERED: '#059669',
}

const EMAIL_RE = /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/
const emailsOf = (b: Booking) => b.clientEmails ?? (b.clientEmail ? [b.clientEmail] : [])

const fmtDate = (d: string | null) => d ? new Date(d).toLocaleDateString('es-ES', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'

export default function BoletinPage() {
  const { data: session } = useSession()
  const [containers, setContainers] = useState<Container[]>([])
  const [pendingCount, setPendingCount] = useState(0)
  const [loading, setLoading] = useState(true)

  // Send dialog
  const [sendContainer, setSendContainer] = useState<Container | null>(null)
  const [editEtd, setEditEtd] = useState('')
  const [editEta, setEditEta] = useState('')
  const [sending, setSending] = useState(false)
  const [snackMsg, setSnackMsg] = useState('')
  // Correos por línea (bookingId → correos), editables antes de enviar
  const [emails, setEmails] = useState<Record<string, string[]>>({})
  const [nuevo, setNuevo] = useState<Record<string, string>>({})
  const [emailError, setEmailError] = useState<Record<string, string>>({})

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/boletin')
      const data = await res.json()
      setContainers(data.containers || [])
      setPendingCount(data.pendingCount || 0)
    } catch { /* ignore */ }
    finally { setLoading(false) }
  }, [])

  useEffect(() => { load() }, [load])

  const openSendDialog = (c: Container) => {
    setSendContainer(c)
    setEditEtd(c.etd ? c.etd.split('T')[0] : '')
    setEditEta(c.eta ? c.eta.split('T')[0] : '')
    setEmails(Object.fromEntries(c.bookings.map(b => [b.id, emailsOf(b)])))
    setNuevo({})
    setEmailError({})
  }

  const quitarEmail = (id: string, e: string) => setEmails(m => ({ ...m, [id]: (m[id] || []).filter(x => x !== e) }))
  // Acepta varios a la vez separados por coma, punto y coma o espacio
  const agregarEmail = (id: string) => {
    const parts = (nuevo[id] || '').split(/[\s,;]+/).map(x => x.trim().toLowerCase()).filter(Boolean)
    if (!parts.length) return
    const malos = parts.filter(x => !EMAIL_RE.test(x))
    if (malos.length) { setEmailError(m => ({ ...m, [id]: `Correo inválido: ${malos.join(', ')}` })); return }
    setEmails(m => ({ ...m, [id]: Array.from(new Set([...(m[id] || []), ...parts])) }))
    setNuevo(m => ({ ...m, [id]: '' }))
    setEmailError(m => ({ ...m, [id]: '' }))
  }
  const totalDestinatarios = new Set(Object.values(emails).flat()).size

  const handleSend = async () => {
    if (!sendContainer) return
    setSending(true)

    // El servidor guarda las fechas corregidas, arma los destinatarios y manda
    // a cada cliente solo sus líneas (ver src/lib/boletin.ts).
    const etdChanged = editEtd !== (sendContainer.etd?.split('T')[0] || '')
    const etaChanged = editEta !== (sendContainer.eta?.split('T')[0] || '')

    if (totalDestinatarios === 0) {
      setSnackMsg('Agrega al menos un correo para enviar el boletín')
      setSending(false)
      return
    }

    try {
      const res = await fetch('/api/boletin/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          containerId: sendContainer.id,
          ...(etdChanged && { etd: editEtd || null }),
          ...(etaChanged && { eta: editEta || null }),
          recipients: emails,
        }),
      })
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.error || 'Error al enviar boletín')
      }
      const data = await res.json()
      const sent = data.results?.filter((r: any) => r.success).length || 0
      const failed = (data.results?.length || 0) - sent
      setSnackMsg(`Boletín enviado a ${sent} correo(s)${failed ? ` · ${failed} con error` : ''}`)
      setSendContainer(null)
      load()
    } catch (e: any) {
      setSnackMsg(e.message || 'Error al enviar boletín')
    } finally {
      setSending(false)
    }
  }

  const isPending = (c: Container) => c.status !== 'OPEN' && (c.daysSinceLastBulletin === null || c.daysSinceLastBulletin >= 7)

  return (
    <Box>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, mb: 1 }}>
        <Email sx={{ color: '#CA8A04', fontSize: 28 }} />
        <Typography variant="h5" sx={{ fontWeight: 700, color: 'text.primary' }}>Boletín Semanal de Contenedores</Typography>
      </Box>
      <Typography variant="body2" sx={{ color: '#6B7280', mb: 3 }}>
        Envía actualizaciones semanales a los clientes sobre el estado de sus contenedores. Cada cliente recibe solo su propia carga.
      </Typography>

      {/* Pending alert */}
      {pendingCount > 0 && (
        <Alert severity="warning" icon={<Warning />} sx={{ mb: 3, borderRadius: 2, border: '1px solid #F59E0B' }}>
          <Typography variant="body2" sx={{ fontWeight: 600 }}>
            {pendingCount} contenedor(es) sin notificar en los últimos 7 días.
          </Typography>
        </Alert>
      )}

      {/* Container Cards */}
      {loading ? (
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 8 }}><CircularProgress sx={{ color: '#CA8A04' }} /></Box>
      ) : containers.length === 0 ? (
        <Alert severity="info">No hay contenedores activos.</Alert>
      ) : (
        <Box sx={{ display: 'grid', gap: 3 }}>
          {containers.map(c => {
            const pending = isPending(c)
            const recipientCount = new Set(c.bookings.flatMap(b => b.clientEmails ?? (b.clientEmail ? [b.clientEmail] : []))).size

            return (
              <Card key={c.id} sx={{
                borderRadius: 3, border: pending ? '2px solid #F59E0B' : '1px solid #E5E7EB',
                boxShadow: pending ? '0 0 0 3px rgba(245,158,11,0.1)' : 'none',
              }}>
                <CardContent sx={{ p: 3 }}>
                  {/* Header */}
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 2, mb: 2 }}>
                    <Box>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, mb: 0.5 }}>
                        <DirectionsBoat sx={{ color: 'text.primary', fontSize: 22 }} />
                        <Typography sx={{ fontWeight: 800, fontSize: '1.1rem', color: 'text.primary' }}>
                          {c.containerNumber || c.mblNumber}
                        </Typography>
                        <Chip label={STATUS_LABELS[c.status] || c.status} size="small" sx={{
                          bgcolor: STATUS_COLORS[c.status] || '#6B7280', color: '#fff', fontWeight: 700, fontSize: '0.72rem',
                        }} />
                        {pending && <Chip icon={<Warning sx={{ fontSize: 14 }} />} label="Pendiente" size="small" sx={{ bgcolor: '#FEF3C7', color: '#92400E', fontWeight: 600 }} />}
                      </Box>
                      <Typography variant="body2" sx={{ color: '#6B7280', fontSize: '0.85rem' }}>
                        {c.kind === 'DIRECTO' ? 'BL' : c.kind === 'LCL' ? 'HBL' : 'MBL'}: {c.mblNumber} {c.vessel && `• ${c.vessel}`} {c.voyage && `V.${c.voyage}`}{c.kind === 'DIRECTO' && ' • Contenedor de cliente'}{c.kind === 'LCL' && ' • LCL de cliente'}
                      </Typography>
                      <Box sx={{ display: 'flex', gap: 3, mt: 0.5 }}>
                        <Typography variant="body2" sx={{ color: 'text.secondary', fontSize: '0.85rem' }}>
                          <strong>ETD:</strong> {fmtDate(c.etd)}
                        </Typography>
                        <Typography variant="body2" sx={{ color: 'text.secondary', fontSize: '0.85rem' }}>
                          <strong>ETA:</strong> {fmtDate(c.eta)}
                        </Typography>
                        <Typography variant="body2" sx={{ color: '#9CA3AF', fontSize: '0.82rem' }}>
                          <Schedule sx={{ fontSize: 14, verticalAlign: 'middle', mr: 0.3 }} />
                          {c.lastBulletinDate ? `Último envío: ${fmtDate(c.lastBulletinDate)}` : 'Nunca enviado'}
                        </Typography>
                      </Box>
                    </Box>
                    <Button
                      variant="contained"
                      startIcon={<Send />}
                      onClick={() => openSendDialog(c)}
                      disabled={c.bookings.length === 0}
                      sx={{ bgcolor: '#FACC15', color: '#0A0A0A', '&:hover': { bgcolor: '#EAB308' }, textTransform: 'none', fontWeight: 700, borderRadius: 2 }}
                    >
                      Enviar Boletín ({recipientCount})
                    </Button>
                  </Box>

                  {/* Bookings Table */}
                  <TableContainer>
                    <Table size="small">
                      <TableHead>
                        <TableRow sx={{ '& th': { fontWeight: 700, color: '#6B7280', fontSize: '0.75rem', borderBottom: '2px solid #E5E7EB' } }}>
                          <TableCell>HBL</TableCell>
                          <TableCell>Cliente</TableCell>
                          <TableCell>Email</TableCell>
                          <TableCell align="center">Bultos</TableCell>
                          <TableCell align="center">CBM</TableCell>
                          <TableCell>Descripción</TableCell>
                        </TableRow>
                      </TableHead>
                      <TableBody>
                        {c.bookings.map(b => (
                          <TableRow key={b.id} hover>
                            <TableCell><Typography sx={{ fontFamily: 'monospace', fontSize: '0.82rem', fontWeight: 600, color: '#CA8A04' }}>{b.hblNumber}</Typography></TableCell>
                            <TableCell><Typography sx={{ fontSize: '0.83rem', fontWeight: 600 }}>{b.clientName}</Typography></TableCell>
                            <TableCell>
                              {b.clientEmail
                                ? <Typography sx={{ fontSize: '0.8rem', color: 'text.secondary' }}>{(b.clientEmails ?? [b.clientEmail]).join(', ')}</Typography>
                                : <Chip label="Sin email" size="small" sx={{ fontSize: '0.7rem', bgcolor: '#FEE2E2', color: '#991B1B' }} />
                              }
                            </TableCell>
                            <TableCell align="center"><Typography sx={{ fontSize: '0.83rem' }}>{b.packages ?? '—'}</Typography></TableCell>
                            <TableCell align="center"><Typography sx={{ fontSize: '0.83rem' }}>{b.cbm?.toFixed(3) || '—'}</Typography></TableCell>
                            <TableCell><Typography sx={{ fontSize: '0.8rem', color: '#6B7280', maxWidth: 200, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{b.description || '—'}</Typography></TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </TableContainer>
                </CardContent>
              </Card>
            )
          })}
        </Box>
      )}

      {/* Send Dialog — Preview + Edit dates */}
      <Dialog open={!!sendContainer} onClose={() => setSendContainer(null)} maxWidth="md" fullWidth>
        <DialogTitle sx={{ fontWeight: 700, display: 'flex', alignItems: 'center', gap: 1 }}>
          <Send sx={{ color: '#CA8A04' }} />
          Enviar Boletín — {sendContainer?.containerNumber || sendContainer?.mblNumber}
          <IconButton onClick={() => setSendContainer(null)} sx={{ ml: 'auto' }}><Close /></IconButton>
        </DialogTitle>
        <DialogContent>
          {sendContainer && (
            <Box sx={{ display: 'grid', gap: 3, mt: 1 }}>
              <Alert severity="info">
                Revisa las fechas y los correos antes de enviar.
              </Alert>

              {/* Editable dates */}
              <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap' }}>
                <TextField
                  label="Fecha de Zarpe (ETD)"
                  type="date"
                  value={editEtd}
                  onChange={e => setEditEtd(e.target.value)}
                  InputLabelProps={{ shrink: true }}
                  size="small"
                  sx={{ flex: 1, minWidth: 180 }}
                />
                <TextField
                  label="Fecha de Llegada (ETA)"
                  type="date"
                  value={editEta}
                  onChange={e => setEditEta(e.target.value)}
                  InputLabelProps={{ shrink: true }}
                  size="small"
                  sx={{ flex: 1, minWidth: 180 }}
                />
                <TextField label="Buque" value={sendContainer.vessel || ''} disabled size="small" sx={{ flex: 1, minWidth: 160 }} />
                <TextField label="Estado" value={STATUS_LABELS[sendContainer.status] || sendContainer.status} disabled size="small" sx={{ flex: 1, minWidth: 120 }} />
              </Box>

              {/* Destinatarios por línea: se pueden quitar o agregar correos */}
              <Box>
                <Typography sx={{ fontWeight: 700, fontSize: '0.9rem', mb: 0.5 }}>
                  Destinatarios ({totalDestinatarios} correo{totalDestinatarios === 1 ? '' : 's'})
                </Typography>
                <Typography sx={{ fontSize: '0.75rem', color: 'text.secondary', mb: 1.5 }}>
                  Quita con la ✕ o agrega correos a cada HBL. Cada correo recibe solo las líneas donde aparece; nadie ve la carga de otro cliente.
                  Los cambios valen solo para este envío.
                </Typography>
                <Box sx={{ display: 'grid', gap: 1.5 }}>
                  {sendContainer.bookings.map(b => {
                    const list = emails[b.id] || []
                    return (
                      <Box key={b.id} sx={{ border: '1px solid var(--border-soft)', borderRadius: 2, p: 1.5 }}>
                        <Typography variant="body2" sx={{ mb: 1 }}>
                          <strong style={{ color: '#CA8A04', fontFamily: 'monospace' }}>{b.hblNumber}</strong> — {b.clientName}
                        </Typography>
                        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75, mb: 1 }}>
                          {list.length === 0 && (
                            <Chip label="Sin correo: no recibe el boletín" size="small" sx={{ bgcolor: '#FEE2E2', color: '#991B1B' }} />
                          )}
                          {list.map(e => (
                            <Chip key={e} label={e} size="small" onDelete={() => quitarEmail(b.id, e)} />
                          ))}
                        </Box>
                        <Box sx={{ display: 'flex', gap: 1, alignItems: 'flex-start' }}>
                          <TextField
                            size="small"
                            placeholder="Agregar correo"
                            value={nuevo[b.id] || ''}
                            error={!!emailError[b.id]}
                            helperText={emailError[b.id] || ''}
                            onChange={e => { setNuevo(m => ({ ...m, [b.id]: e.target.value })); setEmailError(m => ({ ...m, [b.id]: '' })) }}
                            onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); agregarEmail(b.id) } }}
                            sx={{ flex: 1, maxWidth: 360 }}
                          />
                          <Button size="small" variant="outlined" startIcon={<Add />} onClick={() => agregarEmail(b.id)}
                            disabled={!(nuevo[b.id] || '').trim()} sx={{ textTransform: 'none', mt: 0.25 }}>
                            Agregar
                          </Button>
                        </Box>
                      </Box>
                    )
                  })}
                </Box>
              </Box>

              {/* Bookings summary */}
              <Box>
                <Typography sx={{ fontWeight: 700, fontSize: '0.9rem', mb: 1 }}>Carga incluida en el boletín:</Typography>
                {sendContainer.bookings.map(b => (
                  <Typography key={b.id} variant="body2" sx={{ color: 'text.secondary', fontSize: '0.85rem' }}>
                    <strong style={{ color: '#CA8A04' }}>{b.hblNumber}</strong> — {b.clientName}{b.packages != null && ` — ${b.packages} bultos`} — {b.description || '—'}
                  </Typography>
                ))}
              </Box>
            </Box>
          )}
        </DialogContent>
        <DialogActions sx={{ p: 2 }}>
          <Button onClick={() => setSendContainer(null)} disabled={sending}>Cancelar</Button>
          <Button
            variant="contained"
            onClick={handleSend}
            disabled={sending || totalDestinatarios === 0 || Object.values(nuevo).some(v => v.trim())}
            startIcon={sending ? <CircularProgress size={16} color="inherit" /> : <Send />}
            sx={{ bgcolor: '#FACC15', color: '#0A0A0A', '&:hover': { bgcolor: '#EAB308' } }}
          >
            {sending ? 'Enviando...' : `Enviar Boletín (${totalDestinatarios})`}
          </Button>
        </DialogActions>
      </Dialog>

      <Snackbar open={!!snackMsg} autoHideDuration={4000} onClose={() => setSnackMsg('')} message={snackMsg} />
    </Box>
  )
}
