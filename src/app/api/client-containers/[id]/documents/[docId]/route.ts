import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth-options'
import { prisma } from '@/lib/prisma'
import { DOCUMENT_KINDS, isStaffRole } from '@/lib/clientContainers'
import { deletePhoto } from '@/lib/photoStorage'

export const dynamic = 'force-dynamic'

type Params = { params: { id: string; docId: string } }

// PATCH { visibleToClient?, kind? } — solo ADMIN/WORKER
export async function PATCH(request: NextRequest, { params }: Params) {
  const session = await getServerSession(authOptions)
  if (!session?.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!isStaffRole(session.user.role)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  const body = await request.json().catch(() => ({}))
  const data: any = {}
  if (typeof body.visibleToClient === 'boolean') data.visibleToClient = body.visibleToClient
  if ((DOCUMENT_KINDS as readonly string[]).includes(body.kind)) data.kind = body.kind
  const res = await prisma.containerDocument.updateMany({ where: { id: params.docId, containerShipmentId: params.id }, data })
  if (!res.count) return NextResponse.json({ error: 'No encontrado' }, { status: 404 })
  return NextResponse.json({ ok: true })
}

export async function DELETE(_request: NextRequest, { params }: Params) {
  const session = await getServerSession(authOptions)
  if (!session?.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!isStaffRole(session.user.role)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  const doc = await prisma.containerDocument.findFirst({ where: { id: params.docId, containerShipmentId: params.id } })
  if (!doc) return NextResponse.json({ error: 'No encontrado' }, { status: 404 })
  await prisma.containerDocument.delete({ where: { id: doc.id } })
  await deletePhoto(doc.storageKey)
  return NextResponse.json({ ok: true })
}
