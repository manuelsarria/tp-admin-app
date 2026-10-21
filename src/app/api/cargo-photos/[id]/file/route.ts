import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth-options'
import { prisma } from '@/lib/prisma'
import { canSeePhotoOwner } from '@/lib/cargoPhotoAccess'
import { signedPhotoUrl } from '@/lib/photoStorage'

export const dynamic = 'force-dynamic'

/**
 * GET /api/cargo-photos/[id]/file[?thumb=1]
 *
 * Revisa sesión y permiso, y redirige a una URL firmada de Backblaze que vence
 * en 10 minutos. Así el <img> de la app es estable y la foto nunca queda
 * expuesta con un link permanente. El navegador guarda la redirección 5
 * minutos para no firmar en cada repintado.
 */
export async function GET(request: NextRequest, { params }: { params: { id: string } }) {
  try {
    const session = await getServerSession(authOptions)
    if (!session?.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const photo = await prisma.cargoPhoto.findUnique({
      where: { id: params.id },
      select: { storageKey: true, thumbKey: true, fclShipmentId: true, cargoManagementId: true, containerShipmentId: true },
    })
    if (!photo) return NextResponse.json({ error: 'No existe' }, { status: 404 })
    if (!(await canSeePhotoOwner(session.user, photo))) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const wantThumb = request.nextUrl.searchParams.get('thumb') === '1'
    const url = await signedPhotoUrl(wantThumb && photo.thumbKey ? photo.thumbKey : photo.storageKey, 600)
    return NextResponse.redirect(url, {
      status: 302,
      headers: { 'Cache-Control': 'private, max-age=300' },
    })
  } catch (error: any) {
    console.error('GET /api/cargo-photos/[id]/file error:', error)
    return NextResponse.json({ error: 'Error interno' }, { status: 500 })
  }
}
