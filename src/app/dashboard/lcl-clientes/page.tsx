'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { useSession } from 'next-auth/react'
import { Box, Typography, TextField, InputAdornment, MenuItem, Button, Skeleton, Alert, Chip, Tooltip } from '@mui/material'
import { Search, Add, Inventory2, Description, ChevronRight, MarkEmailRead, ArrowForward } from '@mui/icons-material'
import { BRAND, MONO, STATUSES, StatusChip, etaHint, fmtDate, fmtNum, voyageProgress } from '@/components/clientContainers/shared'
import { LclFormDialog, SOURCE_LABEL } from '@/components/lclClients/shared'

export default function LclClientesPage() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const { data: session } = useSession()
  const role = session?.user?.role
  // El cliente (portal) ve solo sus LCL y en modo lectura; la API ya le quitó lo interno.
  const staff = role === 'ADMIN' || role === 'WORKER'
  const [rows, setRows] = useState<any[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [q, setQ] = useState('')
  const [status, setStatus] = useState('')
  const [source, setSource] = useState('')
  const [formOpen, setFormOpen] = useState(false)
  // ?booking=<id>: abre el formulario precargado con ese HBL de TP.
  const bookingId = searchParams.get('booking')

  const load = useCallback(async () => {
    try {
      const r = await fetch('/api/lcl-clientes')
      if (!r.ok) throw new Error('No se pudieron cargar los LCL')
      setRows((await r.json()).data)
    } catch (e: any) {
      setError(e.message)
    }
  }, [])
  useEffect(() => { load() }, [load])
  useEffect(() => { if (bookingId && staff) setFormOpen(true) }, [bookingId, staff])

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase()
    return (rows ?? []).filter(r =>
      (!status || r.status === status) &&
      (!source || r.source === source) &&
      (!s || [r.blNumber, r.mblNumber, r.containerNumber, r.vessel, r.shippingLine, r.portOfLoading, r.portOfDischarge, r.clientName, r.clientCode, r.shipperName, r.agentName, r.agentReference, r.description]
        .some(v => (v ?? '').toString().toLowerCase().includes(s))))
  }, [rows, q, status, source])

  const kpi = useMemo(() => {
    const list = rows ?? []
    const week = Date.now() + 7 * 86400000
    return {
      transit: list.filter(r => ['BOOKED', 'LOADED', 'IN_TRANSIT'].includes(r.status)).length,
      arrivingWeek: list.filter(r => ['LOADED', 'IN_TRANSIT'].includes(r.status) && r.eta && new Date(r.eta).getTime() <= week).length,
      noNotice: list.filter(r => r.status !== 'DELIVERED' && !r.lastNoticeAt).length,
      inPort: list.filter(r => ['ARRIVED', 'CUSTOMS', 'RELEASED'].includes(r.status)).length,
    }
  }, [rows])

  return (
    <Box sx={{ p: { xs: 1.5, sm: 2.5 }, maxWidth: 1480, mx: 'auto' }}>
      <Box sx={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 2, flexWrap: 'wrap', mb: 2.5 }}>
        <Box>
          <Typography variant="h5" sx={{ fontWeight: 800, display: 'flex', alignItems: 'center', gap: 1 }}>
            <Inventory2 sx={{ color: BRAND }} /> {staff ? 'LCL de Clientes' : 'Mi Carga LCL'}
          </Typography>
          <Typography sx={{ color: 'text.secondary', fontSize: '0.88rem', mt: 0.25 }}>
            {staff
              ? 'Carga suelta de cada cliente — de nuestra bodega o de otro agente — con su aviso de llegada.'
              : 'Sigue tu carga suelta (LCL): ruta, buque, fechas y documentos.'}
          </Typography>
        </Box>
        {staff && (
        <Button
          variant="contained"
          startIcon={<Add />}
          onClick={() => setFormOpen(true)}
          sx={{ textTransform: 'none', fontWeight: 700, borderRadius: '10px', bgcolor: '#FACC15', color: '#0A0A0A', '&:hover': { bgcolor: '#EAB308' } }}
        >
          Nuevo LCL
        </Button>
        )}
      </Box>

      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'repeat(2, 1fr)', md: 'repeat(4, 1fr)' }, gap: 1.5, mb: 2 }}>
        <Kpi label="En camino" value={kpi.transit} color="#0EA5E9" onClick={() => setStatus('IN_TRANSIT')} />
        <Kpi label="Llegan en 7 días" value={kpi.arrivingWeek} color="#F59E0B" />
        {staff && <Kpi label="Sin aviso de llegada" value={kpi.noNotice} color={BRAND} />}
        <Kpi label="En puerto / aduana" value={kpi.inPort} color="#F97316" onClick={() => setStatus('ARRIVED')} />
      </Box>

      <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap', mb: 2, bgcolor: 'background.paper', border: '1px solid var(--border-soft)', borderRadius: '14px', p: 1.5 }}>
        <TextField
          size="small"
          value={q}
          onChange={e => setQ(e.target.value)}
          placeholder="Buscar HBL, MBL, cliente, contenedor, buque, agente…"
          sx={{ flex: '1 1 320px' }}
          InputProps={{ startAdornment: <InputAdornment position="start"><Search sx={{ color: 'text.secondary' }} /></InputAdornment> }}
        />
        <TextField select size="small" value={status} onChange={e => setStatus(e.target.value)} sx={{ minWidth: 180 }} label="Estado">
          <MenuItem value="">Todos</MenuItem>
          {STATUSES.map(s => <MenuItem key={s.key} value={s.key}>{s.label}</MenuItem>)}
        </TextField>
        {staff && (
        <TextField select size="small" value={source} onChange={e => setSource(e.target.value)} sx={{ minWidth: 170 }} label="Origen">
          <MenuItem value="">Todos</MenuItem>
          <MenuItem value="TP">{SOURCE_LABEL.TP}</MenuItem>
          <MenuItem value="AGENTE">{SOURCE_LABEL.AGENTE}</MenuItem>
        </TextField>
        )}
      </Box>

      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

      <Box sx={{ bgcolor: 'background.paper', border: '1px solid var(--border-soft)', borderRadius: '14px', overflow: 'hidden' }}>
        {rows === null ? (
          <Box sx={{ p: 2 }}>{Array.from({ length: 4 }).map((_, k) => <Skeleton key={k} height={64} />)}</Box>
        ) : filtered.length === 0 ? (
          <Box sx={{ p: 5, textAlign: 'center', color: 'text.secondary' }}>
            <Inventory2 sx={{ fontSize: 44, opacity: 0.35 }} />
            <Typography sx={{ mt: 1 }}>{rows.length ? 'Ningún LCL coincide con el filtro.' : staff ? 'Todavía no hay LCL de clientes.' : 'Todavía no tienes carga LCL registrada.'}</Typography>
          </Box>
        ) : filtered.map(r => (
          <Box
            key={r.id}
            onClick={() => router.push(`/dashboard/lcl-clientes/${r.id}`)}
            sx={{
              display: 'grid', cursor: 'pointer', alignItems: 'center', gap: { xs: 1, md: 2 }, px: 2, py: 1.75,
              gridTemplateColumns: { xs: '1fr auto', md: 'minmax(170px,1.1fr) minmax(170px,1fr) minmax(260px,1.6fr) 140px 110px 24px' },
              '& + &': { borderTop: '1px solid var(--border-soft)' },
              '&:hover': { bgcolor: 'var(--hover-soft)' },
            }}
          >
            <Box sx={{ minWidth: 0 }}>
              <Typography sx={{ fontFamily: MONO, fontWeight: 800, fontSize: '0.92rem' }}>{r.blNumber}</Typography>
              {staff && (
              <Typography sx={{ fontSize: '0.74rem', color: 'text.secondary' }}>
                {SOURCE_LABEL[r.source] ?? r.source}{r.source === 'AGENTE' && r.agentName && ` · ${r.agentName}`}
              </Typography>
              )}
            </Box>
            <Box sx={{ display: { xs: 'block', md: 'none' }, justifySelf: 'end' }}><StatusChip status={r.status} /></Box>
            <Box sx={{ minWidth: 0 }}>
              <Typography sx={{ fontWeight: 700, fontSize: '0.88rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {r.clientName ?? '—'}
              </Typography>
              <Typography sx={{ fontSize: '0.74rem', color: 'text.secondary' }}>
                {[r.shippingLine, r.vessel].filter(Boolean).join(' · ') || 'Naviera por confirmar'}
              </Typography>
            </Box>
            <Box sx={{ minWidth: 0, gridColumn: { xs: '1 / -1', md: 'auto' } }}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, fontSize: '0.84rem' }}>
                <Box component="span" sx={{ fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '40%' }}>{r.portOfLoading || 'Origen'}</Box>
                <MiniProgress p={voyageProgress(r)} />
                <Box component="span" sx={{ fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '40%' }}>{r.portOfDischarge || 'Destino'}</Box>
              </Box>
              <Typography sx={{ fontSize: '0.74rem', color: 'text.secondary', mt: 0.25 }}>
                Zarpe {fmtDate(r.departureDate)} · {r.arrivedAt ? `Arribó ${fmtDate(r.arrivedAt)}` : `ETA ${fmtDate(r.eta)}`}
                {etaHint(r.eta, r.status) && <Box component="span" sx={{ color: '#B45309', fontWeight: 700 }}> · {etaHint(r.eta, r.status)}</Box>}
              </Typography>
            </Box>
            <Box sx={{ display: { xs: 'none', md: 'block' } }}><StatusChip status={r.status} /></Box>
            <Box sx={{ display: { xs: 'none', md: 'block' }, textAlign: 'right' }}>
              <Typography sx={{ fontWeight: 800, fontSize: '0.88rem' }}>{r.totalCbm ? `${fmtNum(r.totalCbm, 3)} m³` : '—'}</Typography>
              <Box sx={{ display: 'flex', gap: 0.75, justifyContent: 'flex-end', alignItems: 'center', color: 'text.secondary' }}>
                {r._count?.documents > 0 && <Tooltip title="Documentos" arrow><Box sx={{ display: 'flex', alignItems: 'center', fontSize: '0.72rem' }}><Description sx={{ fontSize: 14 }} />{r._count.documents}</Box></Tooltip>}
                {r.lastNoticeAt
                  ? <Tooltip title={`Aviso enviado ${fmtDate(r.lastNoticeAt)}`} arrow><MarkEmailRead sx={{ fontSize: 16, color: '#10B981' }} /></Tooltip>
                  : staff && r.status !== 'DELIVERED' && <Chip size="small" label="Sin aviso" sx={{ height: 18, fontSize: '0.66rem', fontWeight: 700, bgcolor: `${BRAND}14`, color: BRAND }} />}
              </Box>
            </Box>
            <ChevronRight sx={{ display: { xs: 'none', md: 'block' }, color: 'text.secondary' }} />
          </Box>
        ))}
      </Box>

      {staff && <LclFormDialog
        open={formOpen}
        bookingId={bookingId}
        onClose={() => { setFormOpen(false); if (bookingId) router.replace('/dashboard/lcl-clientes') }}
        onSaved={id => { setFormOpen(false); router.push(`/dashboard/lcl-clientes/${id}`) }}
      />}
    </Box>
  )
}

function Kpi({ label, value, color, onClick }: { label: string; value: number | string; color: string; onClick?: () => void }) {
  return (
    <Box
      onClick={onClick}
      sx={{
        bgcolor: 'background.paper', border: '1px solid var(--border-soft)', borderRadius: '14px', p: 2,
        borderTop: `3px solid ${color}`, cursor: onClick ? 'pointer' : 'default',
        '&:hover': onClick ? { boxShadow: '0 2px 10px rgba(0,0,0,.06)' } : undefined,
      }}
    >
      <Typography sx={{ fontSize: '1.6rem', fontWeight: 800, color, lineHeight: 1.1 }}>{value}</Typography>
      <Typography sx={{ fontSize: '0.8rem', color: 'text.secondary', mt: 0.25 }}>{label}</Typography>
    </Box>
  )
}

function MiniProgress({ p }: { p: number }) {
  return (
    <Box sx={{ flex: 1, minWidth: 50, position: 'relative', height: 10, display: 'flex', alignItems: 'center' }}>
      <Box sx={{ position: 'absolute', left: 0, right: 0, borderTop: '2px dotted var(--border-mid)' }} />
      <Box sx={{ position: 'absolute', left: 0, width: `${p * 100}%`, height: 2, bgcolor: '#1D4ED8', borderRadius: 1 }} />
      <ArrowForward sx={{ position: 'absolute', right: -6, fontSize: 14, color: p >= 1 ? '#1D4ED8' : 'text.disabled' }} />
    </Box>
  )
}
