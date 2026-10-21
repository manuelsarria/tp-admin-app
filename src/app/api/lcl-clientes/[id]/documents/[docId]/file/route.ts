import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth-options'
import { prisma } from '@/lib/prisma'
import { isStaffRole } from '@/lib/clientContainers'
import { signedFileUrl } from '@/lib/photoStorage'

export const dynamic = 'force-dynamic'

// GET …/file[?download=1] — redirige a una URL firmada de 10 min (solo ADMIN/WORKER).
export async function GET(request: NextRequest, { params }: { params: { id: string; docId: string } }) {
  try {
    const session = await getServerSession(authOptions)
    if (!session?.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    if (!isStaffRole(session.user.role)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

    const doc = await prisma.lclShipmentDocument.findFirst({
      where: { id: params.docId, lclShipmentId: params.id },
      select: { storageKey: true, name: true },
    })
    if (!doc) return NextResponse.json({ error: 'No encontrado' }, { status: 404 })

    const download = request.nextUrl.searchParams.get('download') === '1'
    const url = await signedFileUrl(doc.storageKey, download ? { downloadName: doc.name } : {})
    return NextResponse.redirect(url, { status: 302, headers: { 'Cache-Control': 'private, no-store' } })
  } catch (error) {
    console.error('GET lcl-clientes documents/[docId]/file error:', error)
    return NextResponse.json({ error: 'Error interno' }, { status: 500 })
  }
}
