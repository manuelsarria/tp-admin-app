import { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'
import { randomUUID } from 'crypto'

/**
 * Fotos de carga en Backblaze B2 (API compatible con S3).
 *
 * El bucket es privado: nada se sirve por URL directa. La app entrega una URL
 * firmada que vence en minutos, y solo después de revisar que quien la pide
 * puede ver esa carga (ver src/lib/cargoPhotoAccess.ts).
 *
 * Variables: B2_ENDPOINT, B2_REGION, B2_BUCKET, B2_KEY_ID, B2_APP_KEY.
 */

let client: S3Client | null = null

function config() {
  const { B2_ENDPOINT, B2_REGION, B2_BUCKET, B2_KEY_ID, B2_APP_KEY } = process.env
  if (!B2_ENDPOINT || !B2_REGION || !B2_BUCKET || !B2_KEY_ID || !B2_APP_KEY) {
    throw new Error('Backblaze B2 no está configurado (faltan variables B2_* en el .env)')
  }
  return { endpoint: B2_ENDPOINT, region: B2_REGION, bucket: B2_BUCKET, keyId: B2_KEY_ID, appKey: B2_APP_KEY }
}

function s3() {
  if (!client) {
    const c = config()
    client = new S3Client({
      region: c.region,
      endpoint: c.endpoint.startsWith('http') ? c.endpoint : `https://${c.endpoint}`,
      credentials: { accessKeyId: c.keyId, secretAccessKey: c.appKey },
    })
  }
  return client
}

export const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp']
/** El navegador ya las comprime (~300 KB); el tope es por si llega una sin comprimir. */
export const MAX_PHOTO_SIZE = 12 * 1024 * 1024

/** El tipo real sale de los primeros bytes, no de lo que diga el navegador. */
export function sniffImage(buf: Buffer): string | null {
  if (buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg'
  if (buf.length > 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png'
  if (buf.length > 12 && buf.subarray(0, 4).toString() === 'RIFF' && buf.subarray(8, 12).toString() === 'WEBP') return 'image/webp'
  return null
}

const EXT: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }

/** Llave del objeto: agrupada por carga o contenedor para poder ubicarla en el bucket. */
export function photoKey(owner: { fclShipmentId?: string | null; cargoManagementId?: string | null; containerShipmentId?: string | null }, mimeType: string, suffix = '') {
  const folder = owner.fclShipmentId
    ? `cargas/${owner.fclShipmentId}`
    : owner.cargoManagementId
      ? `contenedores/${owner.cargoManagementId}`
      : `contenedores-clientes/${owner.containerShipmentId}/fotos`
  return `${folder}/${randomUUID()}${suffix}.${EXT[mimeType] ?? 'jpg'}`
}

export async function putPhoto(key: string, body: Buffer, mimeType: string) {
  await s3().send(new PutObjectCommand({
    Bucket: config().bucket,
    Key: key,
    Body: body,
    ContentType: mimeType,
    CacheControl: 'private, max-age=31536000, immutable',
  }))
}

/** URL firmada para ver la foto. Vence pronto: la app vuelve a firmar en cada vista. */
export async function signedPhotoUrl(key: string, expiresIn = 600) {
  return getSignedUrl(s3(), new GetObjectCommand({ Bucket: config().bucket, Key: key }), { expiresIn })
}

/**
 * URL firmada de un documento. Con `downloadName` el navegador lo descarga con
 * ese nombre; sin él lo abre (un PDF se ve en la pestaña).
 */
export async function signedFileUrl(key: string, { downloadName, expiresIn = 600 }: { downloadName?: string; expiresIn?: number } = {}) {
  const safe = downloadName?.replace(/[^\w.\- ()áéíóúñÁÉÍÓÚÑ]/g, '_')
  return getSignedUrl(s3(), new GetObjectCommand({
    Bucket: config().bucket,
    Key: key,
    ...(safe && { ResponseContentDisposition: `attachment; filename="${safe}"` }),
  }), { expiresIn })
}

/** Llave de un documento de contenedor de cliente. */
export function documentKey(containerShipmentId: string, ext: string) {
  return `contenedores-clientes/${containerShipmentId}/documentos/${randomUUID()}.${ext}`
}

export async function deletePhoto(key: string) {
  try {
    await s3().send(new DeleteObjectCommand({ Bucket: config().bucket, Key: key }))
  } catch (err) {
    // Si el objeto ya no está, no bloquear el borrado del registro.
    console.error('deletePhoto error:', key, err)
  }
}

/** Llave de un documento de LCL de cliente. */
export function lclDocumentKey(lclShipmentId: string, ext: string) {
  return `lcl-clientes/${lclShipmentId}/documentos/${randomUUID()}.${ext}`
}
