import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth-options'
import { prisma } from '@/lib/prisma'
import { canSeePhotoOwner, canUploadPhotos, photoDto } from '@/lib/cargoPhotoAccess'
import { PhotoUploadError, storeUploadedPhoto } from '@/lib/photoUpload'

export const dynamic = 'force-dynamic'

type Owner = { fclShipmentId: string | null; cargoManagementId: string | null; containerShipmentId: string | null }

function ownerFrom(get: (k: string) => string | null): Owner | null {
  const fclShipmentId = get('fclShipmentId')?.trim() || null
  const cargoManagementId = get('cargoManagementId')?.trim() || null
  const containerShipmentId = get('containerShipmentId')?.trim() || null
  // Exactamente uno: carga, consolidado o contenedor de cliente.
  if ([fclShipmentId, cargoManagementId, containerShipmentId].filter(Boolean).length !== 1) return null
  return { fclShipmentId, cargoManagementId, containerShipmentId }
}

function ownerWhere(o: Owner) {
  if (o.fclShipmentId) return { fclShipmentId: o.fclShipmentId }
  if (o.cargoManagementId) return { cargoManagementId: o.cargoManagementId }
  return { containerShipmentId: o.containerShipmentId }
}

// GET /api/cargo-photos?fclShipmentId=... | ?cargoManagementId=...
export async function GET(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions)
    if (!session?.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const owner = ownerFrom(k => request.nextUrl.searchParams.get(k))
    if (!owner) return NextResponse.json({ error: 'Indica de qué carga o contenedor es la foto' }, { status: 400 })
    if (!(await canSeePhotoOwner(session.user, owner))) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const photos = await prisma.cargoPhoto.findMany({
      where: ownerWhere(owner),
      include: { uploadedBy: { select: { name: true } } },
      orderBy: { createdAt: 'asc' },
    })
    return NextResponse.json(photos.map(photoDto))
  } catch (error: any) {
    console.error('GET /api/cargo-photos error:', error)
    return NextResponse.json({ error: 'Error interno' }, { status: 500 })
  }
}

// POST /api/cargo-photos  (multipart: file, thumb?, width?, height?, caption?, fclShipmentId | cargoManagementId)
export async function POST(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions)
    if (!session?.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    if (!canUploadPhotos(session.user.role)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

    const form = await request.formData()
    const owner = ownerFrom(k => (form.get(k) as string | null) ?? null)
    if (!owner) return NextResponse.json({ error: 'Indica de qué carga o contenedor es la foto' }, { status: 400 })

    const exists = owner.fclShipmentId
      ? await prisma.fclShipment.count({ where: { id: owner.fclShipmentId } })
      : owner.cargoManagementId
        ? await prisma.cargoManagement.count({ where: { id: owner.cargoManagementId } })
        : await prisma.containerShipment.count({ where: { id: owner.containerShipmentId! } })
    if (!exists) return NextResponse.json({ error: 'La carga o el contenedor no existe' }, { status: 404 })

    const photo = await storeUploadedPhoto(form, owner, session.user.id)
    return NextResponse.json(photoDto(photo), { status: 201 })
  } catch (error: any) {
    if (error instanceof PhotoUploadError) return NextResponse.json({ error: error.message }, { status: error.status })
    console.error('POST /api/cargo-photos error:', error)
    return NextResponse.json({ error: error?.message?.includes('B2') ? error.message : 'No se pudo guardar la foto' }, { status: 500 })
  }
}
