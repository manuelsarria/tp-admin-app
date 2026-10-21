'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import {
  Box, Typography, Button, IconButton, Dialog, Tooltip, CircularProgress, Alert, TextField,
} from '@mui/material'
import {
  AddAPhoto, PhotoLibrary, Close, ChevronLeft, ChevronRight, DeleteOutline, PhotoCamera, Check,
} from '@mui/icons-material'
import { compressPhoto as compress } from '@/lib/imageCompress'

export interface CargoPhotoItem {
  id: string
  caption: string | null
  width: number | null
  height: number | null
  createdAt: string
  uploadedBy: string | null
  url: string
  thumbUrl: string
}

interface Props {
  /** Exactamente uno de los dueños. */
  fclShipmentId?: string | null
  cargoManagementId?: string | null
  containerShipmentId?: string | null
  canEdit?: boolean
  title?: string
  /** Fotos ya cargadas (ej. las trae el rastreo); si viene, no se vuelve a pedir la lista. */
  initialPhotos?: CargoPhotoItem[]
  emptyText?: string
}

const BRAND = '#CA8A04'

const fmtDate = (s: string) =>
  new Date(s).toLocaleString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })

export function CargoPhotos({ fclShipmentId, cargoManagementId, containerShipmentId, canEdit = false, title = 'Fotos', initialPhotos, emptyText }: Props) {
  const [photos, setPhotos] = useState<CargoPhotoItem[]>(initialPhotos ?? [])
  const [loading, setLoading] = useState(!initialPhotos)
  const [uploading, setUploading] = useState<{ done: number; total: number } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [viewer, setViewer] = useState<number | null>(null)
  const [dragOver, setDragOver] = useState(false)
  const galleryInput = useRef<HTMLInputElement>(null)
  const cameraInput = useRef<HTMLInputElement>(null)

  const ownerQuery = fclShipmentId
    ? `fclShipmentId=${encodeURIComponent(fclShipmentId)}`
    : cargoManagementId
      ? `cargoManagementId=${encodeURIComponent(cargoManagementId)}`
      : `containerShipmentId=${encodeURIComponent(containerShipmentId ?? '')}`

  const load = useCallback(async () => {
    if (!fclShipmentId && !cargoManagementId && !containerShipmentId) return
    setLoading(true)
    try {
      const r = await fetch(`/api/cargo-photos?${ownerQuery}`)
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || 'No se pudieron cargar las fotos')
      setPhotos(await r.json())
    } catch (e: any) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }, [fclShipmentId, cargoManagementId, containerShipmentId, ownerQuery])

  useEffect(() => {
    if (initialPhotos) {
      setPhotos(initialPhotos)
      setLoading(false)
    } else {
      load()
    }
  }, [initialPhotos, load])

  const upload = async (files: FileList | File[]) => {
    const list = Array.from(files).filter(f => f.type.startsWith('image/') || /\.(jpe?g|png|webp|heic|heif)$/i.test(f.name))
    if (!list.length) return
    setError(null)
    setUploading({ done: 0, total: list.length })
    const errors: string[] = []
    for (const file of list) {
      try {
        const { full, thumb } = await compress(file)
        const fd = new FormData()
        fd.append('file', full.blob, 'foto.jpg')
        fd.append('thumb', thumb.blob, 'thumb.jpg')
        fd.append('width', String(full.width))
        fd.append('height', String(full.height))
        if (fclShipmentId) fd.append('fclShipmentId', fclShipmentId)
        else if (cargoManagementId) fd.append('cargoManagementId', cargoManagementId)
        else if (containerShipmentId) fd.append('containerShipmentId', containerShipmentId)
        // En el celular la señal se cae a ratos: un reintento antes de dar la foto por perdida
        let r: Response
        try {
          r = await fetch('/api/cargo-photos', { method: 'POST', body: fd })
        } catch {
          await new Promise(res => setTimeout(res, 1500))
          r = await fetch('/api/cargo-photos', { method: 'POST', body: fd })
        }
        const body = await r.json().catch(() => ({}))
        if (!r.ok) throw new Error(body.error || (r.status === 413 ? 'la foto pesa demasiado' : `error ${r.status}`))
        setPhotos(p => [...p, body])
      } catch (e: any) {
        errors.push(`Foto ${list.indexOf(file) + 1}: ${e?.message || 'no se pudo subir'}`)
      }
      setUploading(u => (u ? { ...u, done: u.done + 1 } : u))
    }
    setUploading(null)
    if (errors.length) setError(errors.join(' · '))
  }

  const remove = async (id: string) => {
    const r = await fetch(`/api/cargo-photos/${id}`, { method: 'DELETE' })
    if (!r.ok) {
      setError('No se pudo borrar la foto')
      return
    }
    setPhotos(p => {
      const next = p.filter(x => x.id !== id)
      setViewer(v => (v === null || next.length === 0 ? null : Math.min(v, next.length - 1)))
      return next
    })
  }

  const saveCaption = async (id: string, caption: string) => {
    const r = await fetch(`/api/cargo-photos/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ caption }),
    })
    if (r.ok) {
      const updated = await r.json()
      setPhotos(p => p.map(x => (x.id === id ? updated : x)))
    }
  }

  if (!fclShipmentId && !cargoManagementId && !containerShipmentId) return null

  return (
    <Box
      onDragOver={canEdit ? e => { e.preventDefault(); setDragOver(true) } : undefined}
      onDragLeave={canEdit ? () => setDragOver(false) : undefined}
      onDrop={canEdit ? e => { e.preventDefault(); setDragOver(false); upload(e.dataTransfer.files) } : undefined}
      sx={{
        border: '1px solid var(--border-soft)', borderRadius: '12px', p: 2,
        bgcolor: dragOver ? `${BRAND}0A` : 'background.paper',
        outline: dragOver ? `2px dashed ${BRAND}` : 'none', transition: 'background-color .15s',
      }}
    >
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap', mb: photos.length || loading ? 1.5 : 0.5 }}>
        {/* En el celular el título va solo arriba y los botones abajo, a lo ancho:
            juntos en una fila no cabían y la página se corría de lado */}
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flex: { xs: '1 1 100%', sm: 1 }, minWidth: 0 }}>
          <PhotoCamera sx={{ fontSize: 20, color: BRAND, flexShrink: 0 }} />
          <Typography sx={{ fontWeight: 800, fontSize: '0.95rem', color: 'text.primary', minWidth: 0 }}>
            {title}{photos.length > 0 && ` (${photos.length})`}
          </Typography>
        </Box>
        {canEdit && (
          <>
            <input ref={cameraInput} type="file" accept="image/*" capture="environment" hidden onChange={e => { if (e.target.files) upload(e.target.files); e.target.value = '' }} />
            <input ref={galleryInput} type="file" accept="image/*" multiple hidden onChange={e => { if (e.target.files) upload(e.target.files); e.target.value = '' }} />
            <Button
              size="small"
              variant="contained"
              startIcon={<AddAPhoto />}
              onClick={() => cameraInput.current?.click()}
              disabled={!!uploading}
              sx={{ display: { xs: 'inline-flex', md: 'none' }, flex: { xs: 1, sm: 'none' }, py: { xs: 1, sm: 0.5 }, textTransform: 'none', fontWeight: 700, bgcolor: '#FACC15', color: '#0A0A0A', '&:hover': { bgcolor: '#EAB308' } }}
            >
              Tomar foto
            </Button>
            <Button
              size="small"
              variant="outlined"
              startIcon={<PhotoLibrary />}
              onClick={() => galleryInput.current?.click()}
              disabled={!!uploading}
              sx={{ flex: { xs: 1, sm: 'none' }, py: { xs: 1, sm: 0.5 }, textTransform: 'none', fontWeight: 700 }}
            >
              Subir fotos
            </Button>
          </>
        )}
      </Box>

      {error && <Alert severity="error" onClose={() => setError(null)} sx={{ mb: 1.5 }}>{error}</Alert>}

      {uploading && (
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1.5, color: 'text.secondary', fontSize: '0.85rem' }}>
          <CircularProgress size={16} /> Subiendo {uploading.done + 1 > uploading.total ? uploading.total : uploading.done + 1} de {uploading.total}…
        </Box>
      )}

      {loading ? (
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, color: 'text.secondary', fontSize: '0.85rem' }}>
          <CircularProgress size={16} /> Cargando fotos…
        </Box>
      ) : photos.length === 0 ? (
        <Typography sx={{ fontSize: '0.85rem', color: 'text.secondary' }}>
          {emptyText ?? (canEdit ? 'Sin fotos todavía. Súbelas aquí o arrástralas a este recuadro.' : 'Sin fotos todavía.')}
        </Typography>
      ) : (
        <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(96px, 1fr))', gap: 1 }}>
          {photos.map((p, k) => (
            <Box
              key={p.id}
              component="button"
              type="button"
              onClick={() => setViewer(k)}
              sx={{
                p: 0, border: '1px solid var(--border-soft)', borderRadius: '8px', overflow: 'hidden', cursor: 'zoom-in',
                aspectRatio: '1 / 1', bgcolor: 'var(--hover-soft)', position: 'relative',
                '&:hover img': { transform: 'scale(1.04)' },
              }}
              aria-label={p.caption || `Foto ${k + 1}`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={p.thumbUrl} alt={p.caption || ''} loading="lazy" style={{ width: '100%', height: '100%', objectFit: 'cover', transition: 'transform .2s', display: 'block' }} />
            </Box>
          ))}
        </Box>
      )}

      <Viewer
        photos={photos}
        index={viewer}
        canEdit={canEdit}
        onIndex={setViewer}
        onDelete={remove}
        onCaption={saveCaption}
      />
    </Box>
  )
}

function Viewer({ photos, index, canEdit, onIndex, onDelete, onCaption }: {
  photos: CargoPhotoItem[]
  index: number | null
  canEdit: boolean
  onIndex: (i: number | null) => void
  onDelete: (id: string) => void
  onCaption: (id: string, caption: string) => void
}) {
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [caption, setCaption] = useState('')
  const photo = index !== null ? photos[index] : null

  useEffect(() => {
    setConfirmDelete(false)
    setCaption(photo?.caption ?? '')
  }, [photo?.id, photo?.caption])

  useEffect(() => {
    if (index === null) return
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return
      if (e.key === 'ArrowRight') onIndex(Math.min(photos.length - 1, index + 1))
      if (e.key === 'ArrowLeft') onIndex(Math.max(0, index - 1))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [index, photos.length, onIndex])

  if (!photo || index === null) return null
  const navSx = { position: 'absolute' as const, top: '50%', transform: 'translateY(-50%)', bgcolor: 'rgba(0,0,0,.45)', color: '#fff', '&:hover': { bgcolor: 'rgba(0,0,0,.65)' } }

  return (
    <Dialog open onClose={() => onIndex(null)} maxWidth="lg" fullWidth PaperProps={{ sx: { bgcolor: '#0B0F17', color: '#fff', borderRadius: 2 } }}>
      <Box sx={{ position: 'relative', display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: { xs: 280, sm: 420 }, bgcolor: '#000' }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={photo.url} alt={photo.caption || ''} style={{ maxWidth: '100%', maxHeight: '75vh', objectFit: 'contain', display: 'block' }} />
        <IconButton onClick={() => onIndex(null)} sx={{ ...navSx, top: 20, right: 8, transform: 'none' }} aria-label="Cerrar"><Close /></IconButton>
        {index > 0 && <IconButton onClick={() => onIndex(index - 1)} sx={{ ...navSx, left: 8 }} aria-label="Anterior"><ChevronLeft /></IconButton>}
        {index < photos.length - 1 && <IconButton onClick={() => onIndex(index + 1)} sx={{ ...navSx, right: 8 }} aria-label="Siguiente"><ChevronRight /></IconButton>}
      </Box>
      <Box sx={{ p: 1.5, display: 'flex', alignItems: 'center', gap: 1.5, flexWrap: 'wrap' }}>
        <Typography sx={{ fontSize: '0.8rem', color: 'rgba(255,255,255,.7)' }}>
          {index + 1} / {photos.length} · {fmtDate(photo.createdAt)}{photo.uploadedBy && ` · ${photo.uploadedBy}`}
        </Typography>
        <Box sx={{ flex: 1, minWidth: 200 }}>
          {canEdit ? (
            <TextField
              size="small"
              fullWidth
              placeholder="Nota (opcional): ej. caja dañada en una esquina"
              value={caption}
              onChange={e => setCaption(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') onCaption(photo.id, caption) }}
              onBlur={() => { if (caption !== (photo.caption ?? '')) onCaption(photo.id, caption) }}
              InputProps={{
                // globals.css pinta los inputs claros: texto oscuro para que se lea.
                sx: { color: '#0F172A', bgcolor: '#fff', fontSize: '0.85rem', borderRadius: '8px' },
                endAdornment: caption !== (photo.caption ?? '') ? (
                  <IconButton size="small" onClick={() => onCaption(photo.id, caption)} sx={{ color: '#10B981' }} aria-label="Guardar nota"><Check fontSize="small" /></IconButton>
                ) : undefined,
              }}
            />
          ) : (
            photo.caption && <Typography sx={{ fontSize: '0.9rem' }}>{photo.caption}</Typography>
          )}
        </Box>
        {canEdit && (confirmDelete ? (
          <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
            <Typography sx={{ fontSize: '0.8rem' }}>¿Borrar esta foto?</Typography>
            <Button size="small" onClick={() => setConfirmDelete(false)} sx={{ color: '#fff', textTransform: 'none' }}>No</Button>
            <Button size="small" variant="contained" color="error" onClick={() => onDelete(photo.id)} sx={{ textTransform: 'none' }}>Sí, borrar</Button>
          </Box>
        ) : (
          <Tooltip title="Borrar foto" arrow>
            <IconButton onClick={() => setConfirmDelete(true)} sx={{ color: '#FCA5A5' }} aria-label="Borrar foto"><DeleteOutline /></IconButton>
          </Tooltip>
        ))}
      </Box>
    </Dialog>
  )
}
