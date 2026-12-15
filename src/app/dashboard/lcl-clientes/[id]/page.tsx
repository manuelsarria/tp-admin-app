'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useSession } from 'next-auth/react'
import { Box, Typography, Button, Alert, Skeleton, IconButton, Tooltip, MenuItem, Menu } from '@mui/material'
import { ArrowBack, Edit, Check, SwapHoriz, ContentCopy, Send, MarkEmailRead, DeleteOutline, OpenInNew } from '@mui/icons-material'
import { BRAND, MONO, STATUSES, RouteCard, StatusChip, statusOf, fmtDate, fmtDateTime, fmtMoney, fmtNum } from '@/components/clientContainers/shared'
import { AvisosCard, Documents, SectionTitle, Timeline, card } from '@/components/clientContainers/ShipmentPanels'
import { ArrivalNoticeDialog, LclFormDialog, LCL_DOC_KINDS, SOURCE_LABEL } from '@/components/lclClients/shared'

export default function LclClientePage({ params }: { params: { id: string } }) {
  const router = useRouter()
  const { data: session } = useSession()
  const [c, setC] = useState<any | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [editOpen, setEditOpen] = useState(false)
  const [noticeOpen, setNoticeOpen] = useState(false)
  const [sentOk, setSentOk] = useState(false)
  const [statusMenu, setStatusMenu] = useState<HTMLElement | null>(null)
  const [copied, setCopied] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)

  const load = useCallback(async () => {
    const r = await fetch(`/api/lcl-clientes/${params.id}`)
    if (!r.ok) {
      setError(r.status === 404 ? 'Este LCL no existe o no tienes acceso.' : 'No se pudo cargar el LCL.')
      return
    }
    setC(await r.json())
  }, [params.id])
  useEffect(() => { load() }, [load])

  const changeStatus = async (status: string) => {
    setStatusMenu(null)
    await fetch(`/api/lcl-clientes/${params.id}`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status }),
    })
    load()
  }
  const remove = async () => {
    const r = await fetch(`/api/lcl-clientes/${params.id}`, { method: 'DELETE' })
    if (r.ok) router.push('/dashboard/lcl-clientes')
  }

  if (error) return <Box sx={{ p: 3 }}><Alert severity="warning">{error}</Alert><BackLink /></Box>
  if (!c) return <Box sx={{ p: 3 }}><Skeleton height={60} /><Skeleton height={220} /><Skeleton height={300} /></Box>

  const s = statusOf(c.status)
  const stepIndex = STATUSES.findIndex(x => x.key === c.status)
  const lastNotice = c.notices?.[0]
  // El cliente ve su LCL en modo lectura (la API ya le quitó lo interno).
  const staff = !!c.canEdit

  return (
    <Box sx={{ p: { xs: 1.5, sm: 2.5 }, maxWidth: 1400, mx: 'auto' }}>
      <BackLink />

      <Box sx={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 2, flexWrap: 'wrap', mb: 2 }}>
        <Box sx={{ minWidth: 0 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, flexWrap: 'wrap' }}>
            <Typography sx={{ fontFamily: MONO, fontWeight: 800, fontSize: { xs: '1.5rem', sm: '1.9rem' }, lineHeight: 1.1 }}>
              {c.blNumber}
            </Typography>
            <StatusChip status={c.status} size="medium" />
            <Tooltip title={copied ? '¡Copiado!' : 'Copiar HBL'} arrow>
              <IconButton size="small" onClick={() => { navigator.clipboard?.writeText(c.blNumber); setCopied(true); setTimeout(() => setCopied(false), 1500) }}>
                {copied ? <Check sx={{ fontSize: 16, color: '#10B981' }} /> : <ContentCopy sx={{ fontSize: 16 }} />}
              </IconButton>
            </Tooltip>
          </Box>
          <Typography sx={{ color: 'text.secondary', mt: 0.5, fontSize: '0.92rem' }}>
            LCL · {c.clientName ?? '—'}{c.clientCode && ` (${c.clientCode})`}{staff && ` · ${SOURCE_LABEL[c.source] ?? c.source}`}
          </Typography>
        </Box>
        {staff && (
        <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
          <Button
            variant="contained"
            startIcon={<Send />}
            onClick={() => { setSentOk(false); setNoticeOpen(true) }}
            sx={{ textTransform: 'none', fontWeight: 700, borderRadius: '10px', bgcolor: '#0F172A', '&:hover': { bgcolor: '#1E293B' } }}
          >
            {lastNotice ? 'Reenviar aviso de llegada' : 'Enviar aviso de llegada'}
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

      {sentOk && <Alert severity="success" sx={{ mb: 2 }} onClose={() => setSentOk(false)}>Aviso de llegada enviado al cliente.</Alert>}

      <Box sx={{ ...card, mb: 2 }}>
        <RouteCard c={c} />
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
          <Box sx={card}>
            <SectionTitle>Embarque</SectionTitle>
            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr 1fr', sm: 'repeat(3, 1fr)' }, gap: 2 }}>
              <Field label="Cliente" value={c.clientName} />
              <Field label="HBL" value={c.blNumber} mono />
              <Field label="MBL" value={c.mblNumber} mono />
              <Field label="Shipper" value={c.shipperName} />
              <Field label="Consignatario" value={c.consigneeName} />
              <Field label="Naviera" value={c.shippingLine} />
              <Field label="Buque" value={c.vessel} />
              <Field label="Viaje" value={c.voyage} />
              <Field label="Lugar de entrega" value={c.placeOfDelivery} />
              <Field label="Contenedor" value={[c.containerNumber, c.containerType].filter(Boolean).join(' · ')} mono />
              <Field label="Sello" value={c.sealNumber} mono />
              <Field label="Arribo real (ATA)" value={c.arrivedAt ? fmtDate(c.arrivedAt) : null} />
            </Box>
          </Box>

          <Box sx={card}>
            <SectionTitle>Carga</SectionTitle>
            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr 1fr', sm: 'repeat(4, 1fr)' }, gap: 2 }}>
              <Field label="Bultos" value={c.pieces != null ? `${c.pieces}${c.packageType ? ` ${c.packageType}` : ''}` : null} strong />
              <Field label="Peso" value={c.totalWeight != null ? `${fmtNum(c.totalWeight)} kg` : null} strong />
              <Field label="Volumen" value={c.totalCbm ? `${fmtNum(c.totalCbm, 3)} m³` : null} strong />
              {staff && <Field label="Valor" value={c.cargoAmount ? fmtMoney(c.cargoAmount) : null} />}
              <Field label="Código HS" value={c.hsCode} mono />
            </Box>
            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '2fr 1fr' }, gap: 2, mt: 2 }}>
              <Block label="Descripción" value={c.description} />
              <Block label="Marcas" value={c.marks} />
            </Box>
            {staff && c.notes && <Box sx={{ mt: 2 }}><Block label="Notas internas" value={c.notes} /></Box>}
          </Box>

          <Timeline c={c} onChange={load} base={`/api/lcl-clientes/${c.id}`} />
        </Box>

        <Box sx={{ display: 'grid', gap: 2, minWidth: 0 }}>
          {!staff && <AvisosCard avisos={c.avisos} />}
          {staff && (
          <Box sx={card}>
            <SectionTitle>Aviso de llegada</SectionTitle>
            {c.notices.length === 0 ? (
              <Typography sx={{ fontSize: '0.88rem', color: 'text.secondary' }}>
                Todavía no se le ha enviado el aviso al cliente{c.clientEmails?.length ? '' : ' (no tiene correo registrado: lo escribes al enviar)'}.
              </Typography>
            ) : (
              <Box sx={{ display: 'grid', gap: 1 }}>
                {c.notices.map((n: any) => (
                  <Box key={n.id} sx={{ display: 'flex', gap: 1, alignItems: 'flex-start' }}>
                    <MarkEmailRead sx={{ fontSize: 18, color: '#10B981', mt: 0.25 }} />
                    <Box sx={{ minWidth: 0 }}>
                      <Typography sx={{ fontSize: '0.86rem', fontWeight: 700 }}>{fmtDateTime(n.sentAt)}{n.sentBy && ` · ${n.sentBy}`}</Typography>
                      <Typography sx={{ fontSize: '0.76rem', color: 'text.secondary', overflowWrap: 'anywhere' }}>
                        Para {n.recipients.join(', ')}{n.cc.length > 0 && ` · CC ${n.cc.join(', ')}`}
                      </Typography>
                    </Box>
                  </Box>
                ))}
              </Box>
            )}
            {c.avisos?.length > 0 && (
              <Typography sx={{ fontSize: '0.76rem', color: 'text.secondary', mt: 1 }}>
                Agente logístico: {c.avisos.length} notificación(es) enviada(s) al cliente.
              </Typography>
            )}
          </Box>
          )}

          {staff && c.source === 'AGENTE' && (c.agentName || c.agentReference) && (
            <Box sx={card}>
              <SectionTitle>Agente que avisó <Box component="span" sx={{ fontSize: '0.72rem', color: 'text.secondary', fontWeight: 600 }}>· interno</Box></SectionTitle>
              <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 2 }}>
                <Field label="Agente" value={c.agentName} />
                <Field label="Su referencia" value={c.agentReference} mono />
              </Box>
            </Box>
          )}
          {staff && c.booking && (
            <Box sx={card}>
              <SectionTitle>HBL de TP</SectionTitle>
              <Button component={Link} href="/dashboard/freight/lcl/bookings" endIcon={<OpenInNew />} size="small" sx={{ textTransform: 'none', fontWeight: 700, fontFamily: MONO }}>
                {c.booking.hblNumber}
              </Button>
            </Box>
          )}

          <Documents
            c={c}
            onChange={load}
            base={`/api/lcl-clientes/${c.id}`}
            kinds={LCL_DOC_KINDS}
            defaultKind="AVISO_AGENTE"
            soloTpKinds={['AVISO_AGENTE']}
            emptyHint="Sube el aviso del agente, el BL, el DMCE, la factura… Elige si es visible para el cliente o solo admin (el aviso del agente siempre es solo admin)."
          />

          {session?.user?.role === 'ADMIN' && (
            <Box sx={{ textAlign: 'right' }}>
              {confirmDelete ? (
                <>
                  <Button size="small" onClick={() => setConfirmDelete(false)} sx={{ textTransform: 'none' }}>No</Button>
                  <Button size="small" color="error" variant="contained" onClick={remove} sx={{ textTransform: 'none' }}>Borrar este LCL</Button>
                </>
              ) : (
                <Button size="small" color="error" startIcon={<DeleteOutline />} onClick={() => setConfirmDelete(true)} sx={{ textTransform: 'none' }}>Borrar LCL</Button>
              )}
            </Box>
          )}
        </Box>
      </Box>

      {staff && (
      <>
      <LclFormDialog open={editOpen} initial={c} onClose={() => setEditOpen(false)} onSaved={() => { setEditOpen(false); load() }} />
      <ArrivalNoticeDialog
        open={noticeOpen}
        lcl={c}
        onClose={() => setNoticeOpen(false)}
        onSent={() => { setNoticeOpen(false); setSentOk(true); load() }}
      />
      </>
      )}
    </Box>
  )
}

function BackLink() {
  return (
    <Button component={Link} href="/dashboard/lcl-clientes" startIcon={<ArrowBack />} size="small" sx={{ textTransform: 'none', color: 'text.secondary', mb: 1.5, fontWeight: 700 }}>
      Volver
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

function Block({ label, value }: { label: string; value?: string | null }) {
  return (
    <Box>
      <Typography sx={{ fontSize: '0.74rem', color: 'text.secondary', fontWeight: 700 }}>{label}</Typography>
      <Typography sx={{ whiteSpace: 'pre-wrap', fontSize: '0.88rem', mt: 0.5, color: value ? 'text.primary' : 'text.secondary' }}>{value || '—'}</Typography>
    </Box>
  )
}
