'use client'

import { useRef, useState } from 'react'
import {
  Box, Typography, Button, Alert, IconButton, Tooltip, TextField, MenuItem, Switch, FormControlLabel, CircularProgress, Chip,
} from '@mui/material'
import {
  Description, PictureAsPdf, Image as ImageIcon, Download, DeleteOutline, Visibility, VisibilityOff, UploadFile, Add,
} from '@mui/icons-material'
import { BRAND, STATUSES, DOC_KINDS, statusOf, fmtDate, fmtDateTime } from '@/components/clientContainers/shared'

// Línea de tiempo y documentos de una ficha de embarque. Los usan Contenedores
// de Clientes y LCL de Clientes; `base` es la API de la ficha (…/[id]).

export const card = { bgcolor: 'background.paper', border: '1px solid var(--border-soft)', borderRadius: '14px', p: { xs: 2, sm: 2.5 } }

export function SectionTitle({ children, action }: { children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1, mb: 1.75 }}>
      <Typography sx={{ fontWeight: 800, fontSize: '1rem', color: 'text.primary' }}>{children}</Typography>
      {action}
    </Box>
  )
}

// ── Línea de tiempo ──────────────────────────────────────────────────────────

export function Timeline({ c, onChange, base }: { c: any; onChange: () => void; base: string }) {
  const [adding, setAdding] = useState(false)
  const [form, setForm] = useState({ title: '', status: '', location: '', note: '', occurredAt: '', visibleToClient: true })
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  const open = () => {
    setForm({ title: '', status: '', location: '', note: '', occurredAt: new Date().toISOString().slice(0, 16), visibleToClient: true })
    setErr(null)
    setAdding(true)
  }
  const save = async () => {
    setSaving(true)
    setErr(null)
    const r = await fetch(`${base}/events`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...form, status: form.status || null, occurredAt: new Date(form.occurredAt).toISOString() }),
    })
    setSaving(false)
    if (!r.ok) { setErr((await r.json().catch(() => ({}))).error || 'No se pudo guardar'); return }
    setAdding(false)
    onChange()
  }
  const toggle = async (e: any) => {
    await fetch(`${base}/events/${e.id}`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ visibleToClient: !e.visibleToClient }),
    })
    onChange()
  }
  const remove = async (e: any) => {
    await fetch(`${base}/events/${e.id}`, { method: 'DELETE' })
    onChange()
  }

  return (
    <Box sx={card}>
      <SectionTitle action={c.canEdit && !adding && (
        <Button size="small" startIcon={<Add />} onClick={open} sx={{ textTransform: 'none', fontWeight: 700 }}>Agregar evento</Button>
      )}>
        Línea de tiempo
      </SectionTitle>

      {adding && (
        <Box sx={{ p: 2, mb: 2, borderRadius: '10px', bgcolor: 'var(--hover-soft)', display: 'grid', gap: 1.5 }}>
          {err && <Alert severity="error">{err}</Alert>}
          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '2fr 1fr' }, gap: 1.5 }}>
            <TextField size="small" label="¿Qué pasó? *" placeholder="Ej.: Transbordo en Manzanillo" value={form.title} onChange={e => setForm(f => ({ ...f, title: e.target.value }))} />
            <TextField size="small" select label="Cambia el estado a" value={form.status} onChange={e => setForm(f => ({ ...f, status: e.target.value }))}>
              <MenuItem value="">No cambia</MenuItem>
              {STATUSES.map(x => <MenuItem key={x.key} value={x.key}>{x.label}</MenuItem>)}
            </TextField>
            <TextField size="small" label="Lugar" value={form.location} onChange={e => setForm(f => ({ ...f, location: e.target.value }))} />
            <TextField size="small" type="datetime-local" label="Fecha" InputLabelProps={{ shrink: true }} value={form.occurredAt} onChange={e => setForm(f => ({ ...f, occurredAt: e.target.value }))} />
          </Box>
          <TextField size="small" multiline minRows={2} label="Detalle (opcional)" value={form.note} onChange={e => setForm(f => ({ ...f, note: e.target.value }))} />
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
            <FormControlLabel
              control={<Switch checked={form.visibleToClient} onChange={e => setForm(f => ({ ...f, visibleToClient: e.target.checked }))} />}
              label={<Typography sx={{ fontSize: '0.85rem' }}>{form.visibleToClient ? 'Visible para el cliente' : 'Nota interna (el cliente no la ve)'}</Typography>}
            />
            <Box sx={{ flex: 1 }} />
            <Button onClick={() => setAdding(false)} sx={{ textTransform: 'none' }}>Cancelar</Button>
            <Button variant="contained" disabled={!form.title.trim() || !form.occurredAt || saving} onClick={save} sx={{ textTransform: 'none', fontWeight: 700, bgcolor: '#FACC15', color: '#0A0A0A', '&:hover': { bgcolor: '#EAB308' } }}>
              {saving ? 'Guardando…' : 'Agregar'}
            </Button>
          </Box>
        </Box>
      )}

      {c.events.length === 0 ? (
        <Typography sx={{ fontSize: '0.88rem', color: 'text.secondary' }}>Sin eventos todavía.</Typography>
      ) : (
        <Box sx={{ position: 'relative' }}>
          {c.events.map((e: any, k: number) => {
            const color = e.status ? statusOf(e.status).color : '#94A3B8'
            return (
              <Box key={e.id} sx={{ display: 'flex', gap: 1.5, position: 'relative', pb: k === c.events.length - 1 ? 0 : 2.25 }}>
                {k < c.events.length - 1 && <Box sx={{ position: 'absolute', left: 6, top: 16, bottom: 0, width: 2, bgcolor: 'var(--border-soft)' }} />}
                <Box sx={{ width: 14, height: 14, borderRadius: '50%', bgcolor: k === 0 ? color : 'background.paper', border: `3px solid ${color}`, mt: 0.4, flexShrink: 0, zIndex: 1 }} />
                <Box sx={{ flex: 1, minWidth: 0, opacity: e.visibleToClient ? 1 : 0.75 }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                    <Typography sx={{ fontWeight: 700, fontSize: '0.92rem' }}>{e.title}</Typography>
                    {!e.visibleToClient && <Chip size="small" label="Interno" sx={{ height: 20, fontSize: '0.68rem', fontWeight: 700 }} />}
                  </Box>
                  <Typography sx={{ fontSize: '0.78rem', color: 'text.secondary' }}>
                    {fmtDateTime(e.occurredAt)}{e.location && ` · ${e.location}`}{c.canEdit && e.createdBy && ` · ${e.createdBy}`}
                  </Typography>
                  {e.note && <Typography sx={{ fontSize: '0.85rem', mt: 0.5, whiteSpace: 'pre-wrap' }}>{e.note}</Typography>}
                </Box>
                {c.canEdit && (
                  <Box sx={{ display: 'flex', alignItems: 'flex-start' }}>
                    <Tooltip title={e.visibleToClient ? 'Ocultar al cliente' : 'Mostrar al cliente'} arrow>
                      <IconButton size="small" onClick={() => toggle(e)}>{e.visibleToClient ? <Visibility fontSize="small" /> : <VisibilityOff fontSize="small" />}</IconButton>
                    </Tooltip>
                    <Tooltip title="Borrar evento" arrow>
                      <IconButton size="small" onClick={() => remove(e)}><DeleteOutline fontSize="small" /></IconButton>
                    </Tooltip>
                  </Box>
                )}
              </Box>
            )
          })}
        </Box>
      )}
    </Box>
  )
}

// ── Documentos ───────────────────────────────────────────────────────────────

export function Documents({ c, onChange, base, kinds = DOC_KINDS, defaultKind = 'BL', emptyHint, soloTpKinds = [] }: {
  c: any
  onChange: () => void
  base: string
  kinds?: { key: string; label: string }[]
  defaultKind?: string
  emptyHint?: string
  /** Tipos que el cliente nunca ve (p. ej. el aviso del otro agente en LCL). */
  soloTpKinds?: string[]
}) {
  const input = useRef<HTMLInputElement>(null)
  const [kind, setKind] = useState(defaultKind)
  // Por defecto "Solo admin": nada queda a la vista del cliente sin querer.
  const [visible, setVisible] = useState(false)
  const soloTp = (k: string) => soloTpKinds.includes(k)
  const [uploading, setUploading] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [confirmId, setConfirmId] = useState<string | null>(null)

  const upload = async (files: FileList | null) => {
    if (!files?.length) return
    setUploading(true)
    setErr(null)
    const errors: string[] = []
    for (const f of Array.from(files)) {
      const fd = new FormData()
      fd.append('file', f)
      fd.append('kind', kind)
      fd.append('visibleToClient', String(visible && !soloTp(kind)))
      const r = await fetch(`${base}/documents`, { method: 'POST', body: fd })
      if (!r.ok) errors.push(`${f.name}: ${(await r.json().catch(() => ({}))).error || 'error'}`)
    }
    setUploading(false)
    if (errors.length) setErr(errors.join(' · '))
    onChange()
  }
  const patch = async (d: any, data: any) => {
    await fetch(`${base}/documents/${d.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) })
    onChange()
  }
  const remove = async (d: any) => {
    setConfirmId(null)
    await fetch(`${base}/documents/${d.id}`, { method: 'DELETE' })
    onChange()
  }
  const kindLabel = (k: string) => kinds.find(x => x.key === k)?.label ?? k
  const size = (b: number) => (b > 1024 * 1024 ? `${(b / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`)

  return (
    <Box
      sx={card}
      onDragOver={c.canEdit ? e => e.preventDefault() : undefined}
      onDrop={c.canEdit ? e => { e.preventDefault(); upload(e.dataTransfer.files) } : undefined}
    >
      <SectionTitle>Documentos{c.documents.length > 0 && ` (${c.documents.length})`}</SectionTitle>

      {c.canEdit && (
        <Box sx={{ display: 'flex', gap: 1, mb: 1.5 }}>
          <TextField select size="small" value={kind} onChange={e => setKind(e.target.value)} sx={{ minWidth: 150 }}>
            {kinds.map(k => <MenuItem key={k.key} value={k.key}>{k.label}</MenuItem>)}
          </TextField>
          <TextField
            select size="small" value={visible && !soloTp(kind) ? 'cliente' : 'admin'} disabled={soloTp(kind)}
            onChange={e => setVisible(e.target.value === 'cliente')} sx={{ minWidth: 170 }}
          >
            <MenuItem value="admin">Solo admin</MenuItem>
            <MenuItem value="cliente">Visible para el cliente</MenuItem>
          </TextField>
          <input ref={input} type="file" hidden multiple accept="application/pdf,image/*" onChange={e => { upload(e.target.files); e.target.value = '' }} />
          <Button
            variant="outlined"
            startIcon={uploading ? <CircularProgress size={16} /> : <UploadFile />}
            disabled={uploading}
            onClick={() => input.current?.click()}
            sx={{ textTransform: 'none', fontWeight: 700, flex: 1 }}
          >
            {uploading ? 'Subiendo…' : 'Subir documento'}
          </Button>
        </Box>
      )}
      {err && <Alert severity="error" sx={{ mb: 1.5 }} onClose={() => setErr(null)}>{err}</Alert>}

      {c.documents.length === 0 ? (
        <Typography sx={{ fontSize: '0.85rem', color: 'text.secondary' }}>
          {c.canEdit ? (emptyHint ?? 'Sube el BL, la factura, el packing list… (PDF o imagen, o arrástralos aquí).') : 'Sin documentos todavía.'}
        </Typography>
      ) : (
        <Box sx={{ display: 'grid', gap: 0.75 }}>
          {c.documents.map((d: any) => (
            <Box key={d.id} sx={{ display: 'flex', alignItems: 'center', gap: 1.25, p: 1, borderRadius: '10px', border: '1px solid var(--border-soft)', opacity: d.visibleToClient ? 1 : 0.8 }}>
              {d.mimeType === 'application/pdf' ? <PictureAsPdf sx={{ color: '#DC2626' }} /> : <ImageIcon sx={{ color: '#2563EB' }} />}
              <Box sx={{ flex: 1, minWidth: 0 }}>
                {c.canEdit && (
                  <Chip
                    size="small"
                    label={d.visibleToClient ? 'Visible para el cliente' : 'Solo admin'}
                    sx={{
                      height: 18, fontSize: '0.66rem', fontWeight: 700, mb: 0.25,
                      bgcolor: d.visibleToClient ? '#DCFCE7' : '#F5F5F4', color: d.visibleToClient ? '#166534' : '#57534E',
                    }}
                  />
                )}
                <Typography
                  component="a"
                  href={d.url}
                  target="_blank"
                  rel="noopener"
                  sx={{ fontWeight: 700, fontSize: '0.86rem', color: 'text.primary', textDecoration: 'none', display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', '&:hover': { textDecoration: 'underline' } }}
                >
                  {d.name}
                </Typography>
                <Typography sx={{ fontSize: '0.72rem', color: 'text.secondary' }}>
                  {kindLabel(d.kind)} · {size(d.size)} · {fmtDate(d.createdAt)}
                </Typography>
              </Box>
              <Tooltip title="Descargar" arrow>
                <IconButton size="small" component="a" href={`${d.url}?download=1`}><Download fontSize="small" /></IconButton>
              </Tooltip>
              {c.canEdit && (confirmId === d.id ? (
                <>
                  <Button size="small" onClick={() => setConfirmId(null)} sx={{ textTransform: 'none', minWidth: 0 }}>No</Button>
                  <Button size="small" color="error" variant="contained" onClick={() => remove(d)} sx={{ textTransform: 'none', minWidth: 0 }}>Borrar</Button>
                </>
              ) : (
                <>
                  {!soloTp(d.kind) && (
                    <Tooltip title={d.visibleToClient ? 'Visible para el cliente — pasar a solo admin' : 'Solo admin — mostrar al cliente'} arrow>
                      <IconButton size="small" onClick={() => patch(d, { visibleToClient: !d.visibleToClient })}>
                        {d.visibleToClient ? <Visibility fontSize="small" /> : <VisibilityOff fontSize="small" />}
                      </IconButton>
                    </Tooltip>
                  )}
                  <Tooltip title="Borrar" arrow>
                    <IconButton size="small" onClick={() => setConfirmId(d.id)}><DeleteOutline fontSize="small" /></IconButton>
                  </Tooltip>
                </>
              ))}
            </Box>
          ))}
        </Box>
      )}
      {!c.canEdit && c.documents.length > 0 && (
        <Typography sx={{ fontSize: '0.72rem', color: 'text.secondary', mt: 1 }}>
          <Description sx={{ fontSize: 12, verticalAlign: 'middle' }} /> Los enlaces son privados y vencen a los pocos minutos.
        </Typography>
      )}
    </Box>
  )
}

// ── Avisos enviados al cliente ───────────────────────────────────────────────

/** Pre-avisos y boletines que ya se le enviaron (aprobados en el Agente Logístico). */
export function AvisosCard({ avisos }: { avisos?: { id: string; tipo: string; asunto: string; enviadoAt: string | null }[] }) {
  return (
    <Box sx={card}>
      <SectionTitle>Notificaciones enviadas</SectionTitle>
      {!avisos?.length ? (
        <Typography sx={{ fontSize: '0.85rem', color: 'text.secondary' }}>
          Aún no hay notificaciones. Le avisaremos por correo cuando su embarque esté por llegar y, mientras navega, cada semana.
        </Typography>
      ) : (
        <Box sx={{ display: 'grid', gap: 1 }}>
          {avisos.map(a => (
            <Box key={a.id} sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
              <Chip
                size="small"
                label={a.tipo === 'PREAVISO' ? 'Pre-aviso de llegada' : 'Boletín semanal'}
                sx={{ height: 20, fontSize: '0.68rem', fontWeight: 700, bgcolor: a.tipo === 'PREAVISO' ? '#FACC15' : '#0A0A0A', color: a.tipo === 'PREAVISO' ? '#0A0A0A' : '#FACC15' }}
              />
              <Typography sx={{ fontSize: '0.82rem', color: 'text.secondary' }}>{fmtDateTime(a.enviadoAt)}</Typography>
            </Box>
          ))}
        </Box>
      )}
    </Box>
  )
}
