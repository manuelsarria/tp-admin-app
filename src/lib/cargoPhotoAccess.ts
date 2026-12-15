import { prisma } from '@/lib/prisma'
import { ALCANCE_MBE_EMPRESA, alcanceDelCliente, aplicarAlcance, esRolCliente, type ClienteSesion } from '@/lib/clientScope'

/**
 * Quién puede ver y quién puede subir fotos de carga/contenedor.
 *
 *  - ADMIN y WORKER: ven y suben todo.
 *  - Clientes (BUSINESS_USER / CUSTOMER_USER): solo ven fotos de SU carga,
 *    con el mismo alcance que el resto de la app (src/lib/clientScope.ts).
 *    Las fotos del contenedor consolidado (CargoManagement) son solo de staff.
 *  - Nadie más.
 *
 * Ojo: el rastreo interno deja buscar cualquier tracking a cualquier sesión
 * (fuera de su alcance, con la misma información que el rastreo público).
 * Las fotos NO: pasan siempre por aquí.
 */

export const PHOTO_EDITOR_ROLES = ['ADMIN', 'WORKER']

export function canUploadPhotos(role?: string | null) {
  return !!role && PHOTO_EDITOR_ROLES.includes(role)
}

/** ¿Este usuario puede ver la carga? */
export async function canSeeShipment(user: ClienteSesion, fclShipmentId: string): Promise<boolean> {
  if (canUploadPhotos(user.role)) return true
  if (!esRolCliente(user.role)) return false
  const alcance = await alcanceDelCliente(user, { conCasillero: true })
  if (!alcance) return false
  const where: any = { id: fclShipmentId }
  aplicarAlcance(where, alcance)
  return (await prisma.fclShipment.count({ where })) > 0
}

/**
 * ¿Este usuario puede ver las fotos del contenedor consolidado? Solo staff:
 * son fotos internas de la carga de TP (mezclan la mercancía de varios
 * clientes), así que ningún cliente las ve, aunque tenga carga en él.
 */
export async function canSeeContainer(user: ClienteSesion, _cargoManagementId: string): Promise<boolean> {
  return canUploadPhotos(user.role)
}

/**
 * `where` de Prisma para los contenedores de cliente (ContainerShipment) que
 * puede ver este usuario, o null si no puede ver ninguno. Mismo alcance que
 * /api/container-shipments: staff todo, cliente su empresa/usuario, MBE sus empresas.
 */
export async function clientContainerScope(user: ClienteSesion): Promise<any | null> {
  if (canUploadPhotos(user.role)) return {}
  if (user.role === 'MBE_MANAGER') return { AND: [ALCANCE_MBE_EMPRESA] }
  if (!esRolCliente(user.role)) return null
  const alcance = await alcanceDelCliente(user, { conCasillero: false })
  if (!alcance) return null
  const where: any = {}
  aplicarAlcance(where, alcance)
  return where
}

/**
 * `where` de Prisma para los LCL de Clientes (LclShipment) que puede ver este
 * usuario, o null si ninguno. Mismo alcance que los Contenedores de Clientes:
 * los dos modelos se acotan por `companyId` / `userId` / empresa MBE.
 */
export async function lclClientScope(user: ClienteSesion): Promise<any | null> {
  return clientContainerScope(user)
}

/** ¿Este usuario puede ver el contenedor de cliente? */
export async function canSeeClientContainer(user: ClienteSesion, containerShipmentId: string): Promise<boolean> {
  const scope = await clientContainerScope(user)
  if (!scope) return false
  return (await prisma.containerShipment.count({ where: { ...scope, id: containerShipmentId } })) > 0
}

export async function canSeePhotoOwner(
  user: ClienteSesion,
  owner: { fclShipmentId?: string | null; cargoManagementId?: string | null; containerShipmentId?: string | null },
): Promise<boolean> {
  if (owner.fclShipmentId) return canSeeShipment(user, owner.fclShipmentId)
  if (owner.cargoManagementId) return canSeeContainer(user, owner.cargoManagementId)
  if (owner.containerShipmentId) return canSeeClientContainer(user, owner.containerShipmentId)
  return false
}

/** Lo que devuelve la API por foto: las URLs pasan por /file, que revisa permisos. */
export function photoDto(p: { id: string; caption: string | null; width: number | null; height: number | null; createdAt: Date; thumbKey: string | null; uploadedBy?: { name: string } | null }) {
  return {
    id: p.id,
    caption: p.caption,
    width: p.width,
    height: p.height,
    createdAt: p.createdAt,
    uploadedBy: p.uploadedBy?.name ?? null,
    url: `/api/cargo-photos/${p.id}/file`,
    thumbUrl: `/api/cargo-photos/${p.id}/file${p.thumbKey ? '?thumb=1' : ''}`,
  }
}
