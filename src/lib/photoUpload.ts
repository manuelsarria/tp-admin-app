import { prisma } from '@/lib/prisma'
import { MAX_PHOTO_SIZE, PHOTO_TYPES, deletePhoto, photoKey, putPhoto, sniffImage } from '@/lib/photoStorage'

/** Dueño de una foto: exactamente uno de estos campos va lleno. */
export type PhotoOwner = {
  fclShipmentId?: string | null
  cargoManagementId?: string | null
  containerShipmentId?: string | null
}

/** Error con el mensaje y el código HTTP que ve quien sube la foto. */
export class PhotoUploadError extends Error {
  constructor(message: string, public status = 400) {
    super(message)
  }
}

/**
 * Valida la imagen del formulario (campos `file`, `thumb?`, `width?`, `height?`,
 * `caption?`), la sube a B2 y crea el registro. Si el registro falla, borra
 * el archivo para no dejarlo huérfano en el bucket.
 */
export async function storeUploadedPhoto(form: FormData, owner: PhotoOwner, uploadedById: string | null) {
  const file = form.get('file')
  if (!(file instanceof File)) throw new PhotoUploadError('Falta la imagen')
  if (file.size > MAX_PHOTO_SIZE) throw new PhotoUploadError('La imagen pesa demasiado (máx. 12 MB)')
  const buf = Buffer.from(await file.arrayBuffer())
  const mimeType = sniffImage(buf)
  if (!mimeType || !PHOTO_TYPES.includes(mimeType)) {
    throw new PhotoUploadError('Solo se aceptan imágenes JPG, PNG o WEBP')
  }

  let thumbBuf: Buffer | null = null
  let thumbType: string | null = null
  const thumb = form.get('thumb')
  if (thumb instanceof File && thumb.size > 0 && thumb.size < 2 * 1024 * 1024) {
    thumbBuf = Buffer.from(await thumb.arrayBuffer())
    thumbType = sniffImage(thumbBuf)
    if (!thumbType) thumbBuf = null
  }

  const storageKey = photoKey(owner, mimeType)
  const thumbKey = thumbBuf && thumbType ? storageKey.replace(/\.[a-z]+$/, `_thumb.${thumbType === 'image/png' ? 'png' : thumbType === 'image/webp' ? 'webp' : 'jpg'}`) : null

  await putPhoto(storageKey, buf, mimeType)
  if (thumbKey && thumbBuf && thumbType) await putPhoto(thumbKey, thumbBuf, thumbType)

  const toInt = (v: FormDataEntryValue | null) => {
    const n = Number(v)
    return Number.isFinite(n) && n > 0 ? Math.round(n) : null
  }
  try {
    return await prisma.cargoPhoto.create({
      data: {
        storageKey,
        thumbKey,
        mimeType,
        size: buf.length,
        width: toInt(form.get('width')),
        height: toInt(form.get('height')),
        caption: ((form.get('caption') as string | null) ?? '').trim().slice(0, 300) || null,
        fclShipmentId: owner.fclShipmentId ?? null,
        cargoManagementId: owner.cargoManagementId ?? null,
        containerShipmentId: owner.containerShipmentId ?? null,
        uploadedById,
      },
      include: { uploadedBy: { select: { name: true } } },
    })
  } catch (err) {
    await deletePhoto(storageKey)
    if (thumbKey) await deletePhoto(thumbKey)
    throw err
  }
}

/** Borra de B2 los archivos de estas fotos (antes de borrar sus registros en cascada). */
export async function deletePhotoFiles(photos: { storageKey: string; thumbKey: string | null }[]) {
  for (const p of photos) {
    await deletePhoto(p.storageKey)
    if (p.thumbKey) await deletePhoto(p.thumbKey)
  }
}
