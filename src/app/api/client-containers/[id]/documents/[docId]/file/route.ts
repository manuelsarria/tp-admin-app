import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth-options'
import { prisma } from '@/lib/prisma'
import { clientContainerScope } from '@/lib/cargoPhotoAccess'
import { isStaffRole } from '@/lib/clientContainers'
import { signedFileUrl } from '@/lib/photoStorage'

export const dynamic = 'force-dynamic'

// GET …/file[?download=1] — revisa que el usuario vea ese contenedor (y que el
// documento no sea interno si es cliente) y redirige a una URL firmada de 10 min.
export async function GET(request: NextRequest, { params }: { params: { id: string; docId: string } }) {
  try {
    const session = await getServerSession(authOptions)
    if (!session?.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    const scope = await clientContainerScope(session.user)
    if (!scope) return NextResponse.json({ error: 'No encontrado' }, { status: 404 })

    const doc = await prisma.containerDocument.findFirst({
      where: {
        id: params.docId,
        containerShipment: { ...scope, id: params.id },
        ...(isStaffRole(session.user.role) ? {} : { visibleToClient: true }),
      },
      select: { storageKey: true, name: true },
    })
    if (!doc) return NextResponse.json({ error: 'No encontrado' }, { status: 404 })

    const download = request.nextUrl.searchParams.get('download') === '1'
    const url = await signedFileUrl(doc.storageKey, download ? { downloadName: doc.name } : {})
    return NextResponse.redirect(url, { status: 302, headers: { 'Cache-Control': 'private, no-store' } })
  } catch (error) {
    console.error('GET documents/[docId]/file error:', error)
    return NextResponse.json({ error: 'Error interno' }, { status: 500 })
  }
}
