'use client'

import { useEffect, useState } from 'react'
import {
  Dialog, DialogTitle, DialogContent, DialogActions, Box, Typography, TextField, MenuItem, Button, Switch,
  FormControlLabel, IconButton, Alert, CircularProgress, Skeleton,
} from '@mui/material'
import { Add, DeleteOutline, Visibility, Download } from '@mui/icons-material'
import { BRAND } from '@/components/clientContainers/shared'
import { blChargesTotal, type ContainerBlData } from '@/lib/containerBl'

type Form = Omit<ContainerBlData, 'grossWeight' | 'measurement' | 'charges'> & {
  grossWeight: string
  measurement: string
  charges: { description: string; amount: string }[]
}

const toForm = (d: ContainerBlData): Form => ({
  ...d,
  grossWeight: d.grossWeight != null ? String(d.grossWeight) : '',
  measurement: d.measurement != null ? String(d.measurement) : '',
  charges: d.charges.map(c => ({ description: c.description, amount: String(c.amount) })),
})

export function GenerarBLDialog({ containerId, open, onClose, onSaved }: {
  containerId: string
  open: boolean
  onClose: () => void
  onSaved: () => void
}) {
  const [form, setForm] = useState<Form | null>(null)
  const [saved, setSaved] = useState(false)
  const [saveToDocuments, setSaveToDocuments] = useState(true)
  const [visibleToClient, setVisibleToClient] = useState(false)
  const [busy, setBusy] = useState<'preview' | 'generate' | null>(null)
  const [err, setErr] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    setForm(null)
    setErr(null)
    fetch(`/api/client-containers/${containerId}/bl`)
      .then(async r => {
        const j = await r.json()
        if (!r.ok) throw new Error(j.error || 'No se pudo cargar el BL')
        setForm(toForm(j.data))
        setSaved(j.saved)
      })
      .catch(e => setErr(e.message))
  }, [open, containerId])

  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm(f => (f ? { ...f, [k]: v } : f))
  const bind = (k: keyof Form) => ({
    value: (form?.[k] as string) ?? '',
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => set(k, e.target.value as any),
  })

  const submit = async (mode: 'preview' | 'generate') => {
    if (!form) return
    setBusy(mode)
    setErr(null)
    // La vista previa ya abre la ventana antes del fetch: si se abre después,
    // el navegador la bloquea como popup.
    const win = mode === 'preview' ? window.open('', '_blank') : null
    try {
      const r = await fetch(`/api/client-containers/${containerId}/bl`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          data: {
            ...form,
            charges: form.charges.filter(c => c.description.trim() || c.amount).map(c => ({ description: c.description, amount: Number(c.amount) || 0 })),
          },
          saveToDocuments: mode === 'generate' && saveToDocuments,
          visibleToClient,
        }),
      })
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || 'No se pudo generar el BL')
      const url = URL.createObjectURL(await r.blob())
      if (win) {
        win.location.href = url
      } else {
        const a = document.createElement('a')
        a.href = url
        a.download = `HBL ${form.hblNumber}${form.draft ? ' DRAFT' : ''}.pdf`
        a.click()
      }
      setTimeout(() => URL.revokeObjectURL(url), 60_000)
      setSaved(true)
      if (mode === 'generate') { onSaved(); onClose() }
    } catch (e: any) {
      win?.close()
      setErr(e.message)
    } finally {
      setBusy(null)
    }
  }

  const total = form ? blChargesTotal(form.charges.map(c => ({ amount: Number(c.amount) || 0 }))) : 0
  const canSubmit = !!form && !!form.hblNumber.trim() && !!form.shipper.trim() && !!form.consignee.trim() && !!form.description.trim() && !busy

  return (
    <Dialog open={open} onClose={busy ? undefined : onClose} maxWidth="md" fullWidth>
      <DialogTitle sx={{ fontWeight: 800 }}>
        Generar BL
        <Typography sx={{ fontSize: '0.82rem', color: 'text.secondary' }}>
          House BL de TP para este contenedor. {saved ? 'Se cargó el último que se guardó.' : 'Precargado con los datos del contenedor y del cliente.'}
        </Typography>
      </DialogTitle>
      <DialogContent dividers>
        {err && <Alert severity="error" sx={{ mb: 2 }} onClose={() => setErr(null)}>{err}</Alert>}
        {!form ? (
          !err && <><Skeleton height={56} /><Skeleton height={120} /><Skeleton height={120} /></>
        ) : (
          <Box sx={{ display: 'grid', gap: 2.5 }}>
            <Section title="Número">
              <Grid cols={2}>
                <TextField size="small" label="N.º de HBL *" {...bind('hblNumber')} inputProps={{ style: { fontFamily: 'monospace' } }} />
                <FormControlLabel
                  control={<Switch checked={form.draft} onChange={e => set('draft', e.target.checked)} />}
                  label={<Typography sx={{ fontSize: '0.88rem' }}>{form.draft ? 'Borrador (sale con marca DRAFT)' : 'Original (sin marca DRAFT)'}</Typography>}
                />
              </Grid>
            </Section>

            <Section title="Partes">
              <Grid cols={3}>
                <TextField size="small" multiline minRows={4} label="Shipper *" placeholder={'Nombre\nDirección\nTeléfono / correo'} {...bind('shipper')} />
                <TextField size="small" multiline minRows={4} label="Consignee *" {...bind('consignee')} />
                <TextField size="small" multiline minRows={4} label="Notify party" {...bind('notifyParty')} />
              </Grid>
              <Grid cols={2}>
                <TextField size="small" multiline minRows={3} label="Name of carrier" {...bind('carrierInfo')} />
                <TextField size="small" multiline minRows={3} label="For delivery of goods, please apply to" {...bind('deliveryAgent')} />
              </Grid>
            </Section>

            <Section title="Ruta">
              <Grid cols={3}>
                <TextField size="small" label="Ocean vessel & voyage" {...bind('vesselVoyage')} />
                <TextField size="small" label="Port of loading" {...bind('portOfLoading')} />
                <TextField size="small" label="Port of discharge" {...bind('portOfDischarge')} />
                <TextField size="small" label="Pre-carriage by" {...bind('preCarriageBy')} />
                <TextField size="small" label="Place of receipt" {...bind('placeOfReceipt')} />
                <TextField size="small" label="Place of delivery" {...bind('placeOfDelivery')} />
                <TextField size="small" label="Final destination" {...bind('finalDestination')} />
              </Grid>
            </Section>

            <Section title="Mercancía">
              <Grid cols={2}>
                <TextField size="small" multiline minRows={2} label="Container / seal / marks" {...bind('marks')} />
                <TextField size="small" label="Bultos" placeholder="Ej.: 583 CARTONS" {...bind('packages')} />
              </Grid>
              <TextField size="small" multiline minRows={4} label="Descripción de la mercancía *" placeholder={'CONCEALED SHOWER MIXER\nOUTSIDE LIGHT\n…'} {...bind('description')} />
              <Grid cols={3}>
                <TextField size="small" label="HS codes" placeholder="4418290090, 7308300000" {...bind('hsCodes')} />
                <TextField size="small" type="number" label="Peso bruto (kg)" {...bind('grossWeight')} />
                <TextField size="small" type="number" label="Medida (m³)" {...bind('measurement')} />
              </Grid>
              <Grid cols={2}>
                <TextField size="small" label="Cláusula" {...bind('clause')} />
                <TextField size="small" label="Equipo" placeholder="1X40' HC - FCL" {...bind('equipmentSummary')} />
              </Grid>
            </Section>

            <Section title="Fletes y emisión">
              <Grid cols={4}>
                <TextField size="small" label="Moneda" {...bind('currency')} />
                <TextField size="small" select label="Flete" value={form.freightTerms} onChange={e => set('freightTerms', e.target.value as any)}>
                  <MenuItem value="COLLECT">Collect</MenuItem>
                  <MenuItem value="PREPAID">Prepaid</MenuItem>
                </TextField>
                <TextField size="small" label="Lugar de emisión" {...bind('placeOfIssue')} />
                <TextField size="small" type="date" label="Fecha de emisión" InputLabelProps={{ shrink: true }} {...bind('dateOfIssue')} />
              </Grid>
              <Box sx={{ display: 'grid', gap: 1 }}>
                {form.charges.map((c, i) => (
                  <Box key={i} sx={{ display: 'flex', gap: 1 }}>
                    <TextField size="small" label="Cargo" placeholder="OCEAN FREIGHT" value={c.description} sx={{ flex: 1 }}
                      onChange={e => set('charges', form.charges.map((x, k) => (k === i ? { ...x, description: e.target.value } : x)))} />
                    <TextField size="small" type="number" label="Monto" value={c.amount} sx={{ width: 140 }}
                      onChange={e => set('charges', form.charges.map((x, k) => (k === i ? { ...x, amount: e.target.value } : x)))} />
                    <IconButton size="small" onClick={() => set('charges', form.charges.filter((_, k) => k !== i))}><DeleteOutline fontSize="small" /></IconButton>
                  </Box>
                ))}
                <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <Button size="small" startIcon={<Add />} onClick={() => set('charges', [...form.charges, { description: form.charges.length ? '' : 'OCEAN FREIGHT', amount: '' }])} sx={{ textTransform: 'none', fontWeight: 700 }}>
                    Agregar cargo
                  </Button>
                  {form.charges.length > 0 && (
                    <Typography sx={{ fontSize: '0.88rem', fontWeight: 800 }}>
                      Total {form.currency} {total.toLocaleString('es-PA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </Typography>
                  )}
                </Box>
              </Box>
            </Section>

            <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap', p: 1.5, borderRadius: '10px', bgcolor: 'var(--hover-soft)' }}>
              <FormControlLabel
                control={<Switch checked={saveToDocuments} onChange={e => setSaveToDocuments(e.target.checked)} />}
                label={<Typography sx={{ fontSize: '0.85rem' }}>Guardar en Documentos</Typography>}
              />
              <FormControlLabel
                disabled={!saveToDocuments}
                control={<Switch checked={visibleToClient} onChange={e => setVisibleToClient(e.target.checked)} />}
                label={<Typography sx={{ fontSize: '0.85rem' }}>{visibleToClient ? 'Visible para el cliente' : 'Interno (el cliente no lo ve)'}</Typography>}
              />
            </Box>
          </Box>
        )}
      </DialogContent>
      <DialogActions sx={{ px: 3, py: 1.5 }}>
        <Button onClick={onClose} disabled={!!busy} sx={{ textTransform: 'none' }}>Cancelar</Button>
        <Button
          variant="outlined"
          startIcon={busy === 'preview' ? <CircularProgress size={16} /> : <Visibility />}
          disabled={!canSubmit}
          onClick={() => submit('preview')}
          sx={{ textTransform: 'none', fontWeight: 700 }}
        >
          Vista previa
        </Button>
        <Button
          variant="contained"
          startIcon={busy === 'generate' ? <CircularProgress size={16} color="inherit" /> : <Download />}
          disabled={!canSubmit}
          onClick={() => submit('generate')}
          sx={{ textTransform: 'none', fontWeight: 700, bgcolor: '#FACC15', color: '#0A0A0A', '&:hover': { bgcolor: '#EAB308' } }}
        >
          Generar BL
        </Button>
      </DialogActions>
    </Dialog>
  )
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Box sx={{ display: 'grid', gap: 1.5 }}>
      <Typography sx={{ fontWeight: 800, fontSize: '0.8rem', textTransform: 'uppercase', letterSpacing: 0.6, color: 'text.secondary' }}>{title}</Typography>
      {children}
    </Box>
  )
}

function Grid({ cols, children }: { cols: number; children: React.ReactNode }) {
  return <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: `repeat(${cols}, minmax(0, 1fr))` }, gap: 1.5 }}>{children}</Box>
}
