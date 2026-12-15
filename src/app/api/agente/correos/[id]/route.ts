export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth-options'
import { prisma } from '@/lib/prisma'
import { sendEmail } from '@/lib/email'
import { EMAIL_RE } from '@/lib/boletin'
import { encabezadosHilo } from '@/lib/hiloEmbarque'
import { correosEquipo } from '@/lib/marcaTp'

const ROLES = ['ADMIN', 'WORKER']

// GET — el correo completo (HTML para la vista previa)
export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions)
  if (!session || !ROLES.includes(session.user.role)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const correo = await prisma.agenteCorreo.findUnique({ where: { id: params.id } })
  if (!correo) return NextResponse.json({ error: 'No encontrado' }, { status: 404 })
  return NextResponse.json({ correo })
}

/**
 * POST — { accion: 'enviar' | 'descartar', destinatarios?: string[] }
 * Enviar lo manda al cliente (con los correos corregidos si vienen) y, si es
 * boletín, lo registra en boletin_envios como el envío manual.
 */
export async function POST(request: NextRequest, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions)
  if (!session || !ROLES.includes(session.user.role)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const body = await request.json().catch(() => ({}))
  const correo = await prisma.agenteCorreo.findUnique({ where: { id: params.id } })
  if (!correo) return NextResponse.json({ error: 'No encontrado' }, { status: 404 })
  if (correo.estado === 'ENVIADO') return NextResponse.json({ error: 'Este correo ya se envió' }, { status: 409 })
  const quien = session.user.name || session.user.email || session.user.id

  if (body?.accion === 'descartar') {
    await prisma.agenteCorreo.update({
      where: { id: correo.id },
      data: { estado: 'DESCARTADO', revisadoAt: new Date(), revisadoPor: quien },
    })
    return NextResponse.json({ ok: true })
  }
  if (body?.accion !== 'enviar') return NextResponse.json({ error: 'Acción inválida' }, { status: 400 })

  let destinatarios = correo.destinatarios
  if (Array.isArray(body.destinatarios)) {
    const lista = Array.from(new Set(body.destinatarios.map((e: unknown) => String(e).trim().toLowerCase()).filter(Boolean))) as string[]
    const malos = lista.filter(e => !EMAIL_RE.test(e))
    if (malos.length) return NextResponse.json({ error: `Correo inválido: ${malos.join(', ')}` }, { status: 400 })
    destinatarios = lista.slice(0, 10)
  }
  if (!destinatarios.length) return NextResponse.json({ error: 'Agregue al menos un correo del cliente' }, { status: 400 })

  // Marcar primero evita que dos clics manden el correo dos veces
  const tomado = await prisma.agenteCorreo.updateMany({
    where: { id: correo.id, estado: { in: ['PENDIENTE', 'ERROR'] } },
    data: { estado: 'ENVIANDO' },
  })
  if (tomado.count === 0) return NextResponse.json({ error: 'Este correo ya se está enviando' }, { status: 409 })

  try {
    await sendEmail(destinatarios, correo.asunto, correo.html, {
      replyTo: correosEquipo()[0],
      headers: encabezadosHilo(correo.embarqueKind, correo.embarqueId),
    })
  } catch (err: any) {
    await prisma.agenteCorreo.update({
      where: { id: correo.id },
      data: { estado: 'ERROR', error: err?.message || String(err), destinatarios },
    })
    return NextResponse.json({ error: `No se pudo enviar: ${err?.message || err}` }, { status: 502 })
  }

  await prisma.agenteCorreo.update({
    where: { id: correo.id },
    data: { estado: 'ENVIADO', destinatarios, error: null, revisadoAt: new Date(), revisadoPor: quien },
  })
  if (correo.tipo === 'BOLETIN' && correo.contenedorId) {
    await prisma.boletinEnvio.createMany({
      data: destinatarios.map(email => ({
        lclContainerId: correo.contenedorId!,
        containerNumber: null,
        mblNumber: correo.numero,
        clienteNombre: correo.cliente,
        clienteEmail: email,
        enviadoPor: `${quien} (agente)`,
      })),
    })
  }
  return NextResponse.json({ ok: true })
}
