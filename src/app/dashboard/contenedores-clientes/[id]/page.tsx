'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import {
  Box, Typography, Button, Alert, Skeleton, IconButton, Tooltip, MenuItem, Menu,
} from '@mui/material'
import {
  ArrowBack, Edit, Check, Email, SwapHoriz, ContentCopy, ReceiptLong,
} from '@mui/icons-material'
import { CargoPhotos } from '@/components/shared/CargoPhotos'
import {
  BRAND, MONO, STATUSES, RouteCard, StatusChip, ContainerFormDialog, statusOf, fmtDate, fmtDateTime,
  fmtMoney, fmtNum,
} from '@/components/clientContainers/shared'
import { GenerarBLDialog } from '@/components/clientContainers/GenerarBLDialog'
import { AvisosCard, Documents, SectionTitle, Timeline, card } from '@/components/clientContainers/ShipmentPanels'


export default function ContenedorClientePage({ params }: { params: { id: string } }) {
  const [c, setC] = useState<any | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [editOpen, setEditOpen] = useState(false)
  const [blOpen, setBlOpen] = useState(false)
  const [statusMenu, setStatusMenu] = useState<HTMLElement | null>(null)
  const [copied, setCopied] = useState(false)

  const load = useCallback(async () => {
    const r = await fetch(`/api/client-containers/${params.id}`)
    if (!r.ok) {
      setError(r.status === 404 ? 'Este contenedor no existe o no tienes acceso.' : 'No se pudo cargar el contenedor.')
      return
    }
    setC(await r.json())
  }, [params.id])
  useEffect(() => { load() }, [load])

  const changeStatus = async (status: string) => {
    setStatusMenu(null)
    await fetch(`/api/client-containers/${params.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    })
    load()
  }

  if (error) return <Box sx={{ p: 3 }}><Alert severity="warning">{error}</Alert><BackLink /></Box>
  if (!c) return <Box sx={{ p: 3 }}><Skeleton height={60} /><Skeleton height={220} /><Skeleton height={300} /></Box>

  const s = statusOf(c.status)
  const stepIndex = STATUSES.findIndex(x => x.key === c.status)

  return (
    <Box sx={{ p: { xs: 1.5, sm: 2.5 }, maxWidth: 1400, mx: 'auto' }}>
      <BackLink />

      {/* Encabezado */}
      <Box sx={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 2, flexWrap: 'wrap', mb: 2 }}>
        <Box sx={{ minWidth: 0 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, flexWrap: 'wrap' }}>
            <Typography sx={{ fontFamily: MONO, fontWeight: 800, fontSize: { xs: '1.5rem', sm: '1.9rem' }, lineHeight: 1.1 }}>
              {c.containerNumber || c.blNumber}
            </Typography>
            <StatusChip status={c.status} size="medium" />
          </Box>
          <Typography sx={{ color: 'text.secondary', mt: 0.5, fontSize: '0.92rem', display: 'flex', alignItems: 'center', gap: 0.5, flexWrap: 'wrap' }}>
            BL <strong style={{ fontFamily: MONO }}>{c.blNumber}</strong>
            <Tooltip title={copied ? '¡Copiado!' : 'Copiar BL'} arrow>
              <IconButton size="small" onClick={() => { navigator.clipboard?.writeText(c.blNumber); setCopied(true); setTimeout(() => setCopied(false), 1500) }}>
                {copied ? <Check sx={{ fontSize: 16, color: '#10B981' }} /> : <ContentCopy sx={{ fontSize: 16 }} />}
              </IconButton>
            </Tooltip>
            · {c.clientName ?? '—'}{c.clientCode && ` (${c.clientCode})`}
          </Typography>
        </Box>
        {c.canEdit && (
          <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
            <Button variant="outlined" startIcon={<ReceiptLong />} onClick={() => setBlOpen(true)} sx={{ textTransform: 'none', fontWeight: 700, borderRadius: '10px' }}>
              Generar BL
            </Button>
            <Button variant="outlined" startIcon={<SwapHoriz />} onClick={e => setStatusMenu(e.currentTarget)} sx={{ textTransform: 'none', fontWeight: 700, borderRadius: '10px' }}>
              Cambiar estado
            </Button>
            <Button variant="contained" startIcon={<Edit />} onClick={() => setEditOpen(true)} sx={{ textTransform: 'none', fontWeight: 700, borderRadius: '10px', bgcolor: '#FACC15', color: '#0A0A0A', '&:hover': { bgcolor: '#EAB308' } }}>
              Editar
            </Button>
            <Menu anchorEl={statusMenu} open={!!statusMenu} onClose={() => setStatusMenu(null)}>
              {STATUSES.map(x => (
                <MenuItem key={x.key} selected={x.key === c.status} onClick={() => changeStatus(x.key)}>
                  <Box sx={{ width: 10, height: 10, borderRadius: '50%', bgcolor: x.color, mr: 1.5 }} /> {x.label}
                </MenuItem>
              ))}
            </Menu>
          </Box>
        )}
      </Box>

      {/* Ruta */}
      <Box sx={{ ...card, mb: 2 }}>
        <RouteCard c={c} />
        {/* Avance por estados */}
        <Box sx={{ display: 'flex', mt: 3, overflowX: 'auto', pb: 0.5 }}>
          {STATUSES.map((x, k) => {
            const done = k <= stepIndex
            return (
              <Box key={x.key} sx={{ flex: '1 0 88px', textAlign: 'center', position: 'relative' }}>
                {k > 0 && <Box sx={{ position: 'absolute', top: 7, right: '50%', width: '100%', height: 2, bgcolor: done ? s.color : 'var(--border-mid)' }} />}
                <Box sx={{
                  width: 16, height: 16, borderRadius: '50%', mx: 'auto', position: 'relative',
                  bgcolor: done ? s.color : 'background.paper', border: `2px solid ${done ? s.color : 'var(--border-mid)'}`,
                  boxShadow: k === stepIndex ? `0 0 0 4px ${s.color}33` : 'none',
                }} />
                <Typography sx={{ fontSize: '0.72rem', mt: 0.75, fontWeight: k === stepIndex ? 800 : 500, color: done ? 'text.primary' : 'text.secondary' }}>
                  {x.label}
                </Typography>
              </Box>
            )
          })}
        </Box>
      </Box>

      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: 'minmax(0, 1.6fr) minmax(0, 1fr)' }, gap: 2, alignItems: 'start' }}>
        <Box sx={{ display: 'grid', gap: 2, minWidth: 0 }}>
          {/* Detalles */}
          <Box sx={card}>
            <SectionTitle>Detalles del contenedor</SectionTitle>
            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr 1fr', sm: 'repeat(3, 1fr)' }, gap: 2 }}>
              <Field label="Cliente" value={c.clientName} />
              <Field label="BL" value={c.blNumber} mono />
              <Field label="Booking" value={c.bookingNumber} mono />
              <Field label="N.º de contenedor" value={c.containerNumber} mono />
              <Field label="Tipo" value={c.containerType} />
              <Field label="Sello" value={c.sealNumber} mono />
              <Field label="Naviera" value={c.shippingLine} />
              <Field label="Buque" value={c.vessel} />
              <Field label="Viaje" value={c.voyage} />
              <Field label="Zarpe (ETD)" value={fmtDate(c.departureDate)} />
              <Field label="Llegada (ETA)" value={fmtDate(c.eta)} />
              <Field label="Arribo real (ATA)" value={c.arrivedAt ? fmtDate(c.arrivedAt) : null} />
              <Field label="CBM" value={c.totalCbm ? `${fmtNum(c.totalCbm)} m³` : null} strong />
              <Field label="Monto de la carga" value={c.cargoAmount ? fmtMoney(c.cargoAmount) : null} strong />
              <Field label="Peso total (BL)" value={c.totalWeight != null ? `${fmtNum(c.totalWeight, 0)} kg` : null} strong />
            </Box>
            <Box sx={{ mt: 2 }}>
              <Typography sx={{ fontSize: '0.74rem', color: 'text.secondary', fontWeight: 700 }}>Notas / descripción</Typography>
              <Typography sx={{ whiteSpace: 'pre-wrap', fontSize: '0.9rem', mt: 0.5, color: c.notes ? 'text.primary' : 'text.secondary' }}>
                {c.notes || 'Sin notas.'}
              </Typography>
            </Box>
          </Box>

          <Timeline c={c} onChange={load} base={`/api/client-containers/${c.id}`} />
        </Box>

        <Box sx={{ display: 'grid', gap: 2, minWidth: 0 }}>
          <Documents c={c} onChange={load} base={`/api/client-containers/${c.id}`} />
          <AvisosCard avisos={c.avisos} />
          <CargoPhotos
            key={c.id}
            containerShipmentId={c.id}
            initialPhotos={c.photos}
            canEdit={c.canEdit}
            title="Fotos del contenedor"
          />
          {c.canEdit && (
            <Box sx={card}>
              <SectionTitle>Boletín semanal</SectionTitle>
              <Typography sx={{ fontSize: '0.88rem', color: 'text.secondary' }}>
                {c.lastBulletin
                  ? <>Último envío: <strong>{fmtDateTime(c.lastBulletin.enviadoAt)}</strong> por {c.lastBulletin.enviadoPor}</>
                  : 'Todavía no se ha enviado ningún boletín de este contenedor.'}
              </Typography>
              <Button component={Link} href="/dashboard/freight/boletin" startIcon={<Email />} size="small" sx={{ mt: 1, textTransform: 'none', fontWeight: 700 }}>
                Ir al Boletín Semanal
              </Button>
            </Box>
          )}
        </Box>
      </Box>

      {c.canEdit && (
        <>
          <ContainerFormDialog open={editOpen} initial={c} onClose={() => setEditOpen(false)} onSaved={() => { setEditOpen(false); load() }} />
          <GenerarBLDialog containerId={c.id} open={blOpen} onClose={() => setBlOpen(false)} onSaved={load} />
        </>
      )}
    </Box>
  )
}

function BackLink() {
  return (
    <Button component={Link} href="/dashboard/contenedores-clientes" startIcon={<ArrowBack />} size="small" sx={{ textTransform: 'none', color: 'text.secondary', mb: 1.5, fontWeight: 700 }}>
      Contenedores
    </Button>
  )
}

function Field({ label, value, mono, strong }: { label: string; value?: string | null; mono?: boolean; strong?: boolean }) {
  return (
    <Box sx={{ minWidth: 0 }}>
      <Typography sx={{ fontSize: '0.74rem', color: 'text.secondary', fontWeight: 700 }}>{label}</Typography>
      <Typography sx={{
        fontSize: '0.92rem', fontFamily: mono && value ? MONO : undefined, fontWeight: strong ? 800 : 600,
        color: value ? 'text.primary' : 'text.disabled', overflowWrap: 'anywhere',
      }}>
        {value || '—'}
      </Typography>
    </Box>
  )
}
