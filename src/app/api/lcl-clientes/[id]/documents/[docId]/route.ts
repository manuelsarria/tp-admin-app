import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth-options'
import { prisma } from '@/lib/prisma'
import { isStaffRole } from '@/lib/clientContainers'
import { LCL_DOCUMENT_KINDS as DOCUMENT_KINDS } from '@/lib/lclClients'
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
  if ((DOCUMENT_KINDS as readonly string[]).includes(body.kind)) data.kind = body.kind
  const res = await prisma.lclShipmentDocument.updateMany({ where: { id: params.docId, lclShipmentId: params.id }, data })
  if (!res.count) return NextResponse.json({ error: 'No encontrado' }, { status: 404 })
  return NextResponse.json({ ok: true })
}

export async function DELETE(_request: NextRequest, { params }: Params) {
  const session = await getServerSession(authOptions)
  if (!session?.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!isStaffRole(session.user.role)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  const doc = await prisma.lclShipmentDocument.findFirst({ where: { id: params.docId, lclShipmentId: params.id } })
  if (!doc) return NextResponse.json({ error: 'No encontrado' }, { status: 404 })
  await prisma.lclShipmentDocument.delete({ where: { id: doc.id } })
  await deletePhoto(doc.storageKey)
  return NextResponse.json({ ok: true })
}
