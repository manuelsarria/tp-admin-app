import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth-options'
import { prisma } from '@/lib/prisma'
import { canUploadPhotos, photoDto } from '@/lib/cargoPhotoAccess'
import { deletePhoto } from '@/lib/photoStorage'

export const dynamic = 'force-dynamic'

// PATCH /api/cargo-photos/[id]  { caption }
export async function PATCH(request: NextRequest, { params }: { params: { id: string } }) {
  try {
    const session = await getServerSession(authOptions)
    if (!session?.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    if (!canUploadPhotos(session.user.role)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

    const body = await request.json().catch(() => ({}))
    const caption = typeof body.caption === 'string' ? body.caption.trim().slice(0, 300) || null : null
    const photo = await prisma.cargoPhoto.update({
      where: { id: params.id },
      data: { caption },
      include: { uploadedBy: { select: { name: true } } },
    })
    return NextResponse.json(photoDto(photo))
  } catch (error: any) {
    if (error?.code === 'P2025') return NextResponse.json({ error: 'No existe' }, { status: 404 })
    console.error('PATCH /api/cargo-photos/[id] error:', error)
    return NextResponse.json({ error: 'Error interno' }, { status: 500 })
  }
}

// DELETE /api/cargo-photos/[id]
export async function DELETE(_request: NextRequest, { params }: { params: { id: string } }) {
  try {
    const session = await getServerSession(authOptions)
    if (!session?.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    if (!canUploadPhotos(session.user.role)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

    const photo = await prisma.cargoPhoto.findUnique({ where: { id: params.id } })
    if (!photo) return NextResponse.json({ error: 'No existe' }, { status: 404 })

    await prisma.cargoPhoto.delete({ where: { id: photo.id } })
    await deletePhoto(photo.storageKey)
    if (photo.thumbKey) await deletePhoto(photo.thumbKey)
    return NextResponse.json({ ok: true })
  } catch (error: any) {
    console.error('DELETE /api/cargo-photos/[id] error:', error)
    return NextResponse.json({ error: 'Error interno' }, { status: 500 })
  }
}
