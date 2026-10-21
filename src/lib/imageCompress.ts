/**
 * Compresión de fotos en el navegador antes de subirlas a Backblaze.
 * La usan las fotos de carga, los retiros de bodega y la vista del chofer.
 */

const FULL_MAX = 1600
const THUMB_MAX = 400

// Una foto de celular pesa 4–8 MB; así sube ~300 KB y la miniatura ~30 KB.
// Fotos con mucho detalle (grava, carga a contraluz) quedaban en >1 MB a
// 1600 px: se vuelve a comprimir hasta quedar bajo TARGET_BYTES.
const TARGET_BYTES = 700 * 1024
const INTENTOS: [number, number][] = [[FULL_MAX, 0.82], [FULL_MAX, 0.7], [1280, 0.7], [1024, 0.65]]

async function decode(file: File): Promise<ImageBitmap | HTMLImageElement> {
  try {
    // imageOrientation respeta la rotación EXIF de las fotos de celular.
    return await createImageBitmap(file, { imageOrientation: 'from-image' } as ImageBitmapOptions)
  } catch {
    const url = URL.createObjectURL(file)
    try {
      const img = new Image()
      img.src = url
      await img.decode()
      return img
    } finally {
      URL.revokeObjectURL(url)
    }
  }
}

function toJpeg(src: ImageBitmap | HTMLImageElement, max: number, quality: number): Promise<{ blob: Blob; width: number; height: number }> {
  const w0 = 'naturalWidth' in src ? src.naturalWidth : src.width
  const h0 = 'naturalHeight' in src ? src.naturalHeight : src.height
  const scale = Math.min(1, max / Math.max(w0, h0))
  const width = Math.max(1, Math.round(w0 * scale))
  const height = Math.max(1, Math.round(h0 * scale))
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#fff' // PNG con transparencia → fondo blanco en JPG
  ctx.fillRect(0, 0, width, height)
  ctx.drawImage(src, 0, 0, width, height)
  return new Promise((resolve, reject) =>
    canvas.toBlob(b => (b ? resolve({ blob: b, width, height }) : reject(new Error('No se pudo comprimir'))), 'image/jpeg', quality),
  )
}

/** Foto completa (~300 KB) y miniatura (~30 KB) en JPG, listas para subir. */
export async function compressPhoto(file: File) {
  let img: ImageBitmap | HTMLImageElement
  try {
    img = await decode(file)
  } catch {
    throw new Error(`“${file.name}” no es una imagen que el navegador pueda abrir (¿HEIC?). Expórtala como JPG.`)
  }
  let full = await toJpeg(img, FULL_MAX, 0.82)
  for (const [max, quality] of INTENTOS.slice(1)) {
    if (full.blob.size <= TARGET_BYTES) break
    full = await toJpeg(img, max, quality)
  }
  const thumb = await toJpeg(img, THUMB_MAX, 0.72)
  if ('close' in img) img.close()
  return { full, thumb }
}
