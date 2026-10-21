export const runtime = 'nodejs'

import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { z } from 'zod'
import { authOptions } from '@/lib/auth-options'
import { prisma } from '@/lib/prisma'
import { isStaffRole } from '@/lib/clientContainers'
import { arrivalNoticeSchema, defaultNoticeMessage } from '@/lib/lclClients'
import { noticeDataFor, noticeEmailHtml, noticeSubject } from '@/lib/lclNotice'
import { renderLclNoticePdf } from '@/lib/pdf/renderLclNotice'
import { sendEmail, type EmailAttachment } from '@/lib/email'

export const dynamic = 'force-dynamic'

type Params = { params: { id: string } }

async function loadShipment(id: string) {
  return prisma.lclShipment.findUnique({ where: { id }, include: { company: { select: { name: true } } } })
}

// GET …/notice — borrador del aviso: asunto y mensaje por defecto.
export async function GET(_request: NextRequest, { params }: Params) {
  const session = await getServerSession(authOptions)
  if (!session?.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!isStaffRole(session.user.role)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  const s = await loadShipment(params.id)
  if (!s) return NextResponse.json({ error: 'No encontrado' }, { status: 404 })
  return NextResponse.json({ subject: noticeSubject({ hblNumber: s.blNumber }), message: defaultNoticeMessage(s) })
}

// POST …/notice
//  { preview: true, message }            → el PDF del aviso, para revisarlo
//  { to, cc, subject, message } → envía el correo con el PDF del aviso de TP.
//  Es el único adjunto: los documentos del LCL (BL y avisos del agente) nunca salen al cliente.
export async function POST(request: NextRequest, { params }: Params) {
  try {
    const session = await getServerSession(authOptions)
    if (!session?.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    if (!isStaffRole(session.user.role)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

    const s = await loadShipment(params.id)
    if (!s) return NextResponse.json({ error: 'No encontrado' }, { status: 404 })
    const body = await request.json().catch(() => ({}))

    if (body?.preview) {
      const data = await noticeDataFor(s, String(body.message || defaultNoticeMessage(s)).slice(0, 5000))
      const pdf = await renderLclNoticePdf(data)
      return new NextResponse(new Uint8Array(pdf), {
        headers: {
          'Content-Type': 'application/pdf',
          'Content-Disposition': `inline; filename="Aviso-de-llegada-${s.blNumber}.pdf"`,
          'Cache-Control': 'private, no-store',
        },
      })
    }

    const input = arrivalNoticeSchema.parse(body)
    const data = await noticeDataFor(s, input.message)
    const pdf = await renderLclNoticePdf(data)
    const attachments: EmailAttachment[] = [
      { name: `Aviso-de-llegada-${s.blNumber}.pdf`, content: pdf.toString('base64') },
    ]

    await sendEmail(input.to, input.subject, noticeEmailHtml(data), { cc: input.cc, attachments })

    const notice = await prisma.$transaction(async tx => {
      const n = await tx.lclArrivalNotice.create({
        data: {
          lclShipmentId: s.id,
          recipients: input.to,
          cc: input.cc,
          subject: input.subject,
          message: input.message,
          attachments: attachments.map(a => a.name),
          sentById: session.user.id,
        },
      })
      await tx.lclShipmentEvent.create({
        data: {
          lclShipmentId: s.id,
          title: 'Aviso de llegada enviado al cliente',
          note: `Para: ${input.to.join(', ')}${input.cc.length ? ` · CC: ${input.cc.join(', ')}` : ''}`,
          occurredAt: new Date(),
          visibleToClient: false,
          createdById: session.user.id,
        },
      })
      return n
    })
    return NextResponse.json({ ok: true, id: notice.id })
  } catch (error: any) {
    if (error instanceof z.ZodError) return NextResponse.json({ error: error.issues[0]?.message || 'Datos inválidos' }, { status: 400 })
    console.error('POST /api/lcl-clientes/[id]/notice error:', error)
    return NextResponse.json({ error: error?.message?.startsWith('No se pudo') || error?.message?.includes('Brevo') ? error.message : 'No se pudo enviar el aviso' }, { status: 500 })
  }
}
