import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth-options'
import { createQuoteWithNumber, normalQuoteNumber } from '@/lib/quoteNumber'

export async function GET(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions)
    if (!session || !['ADMIN', 'WORKER'].includes(session.user.role)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { searchParams } = new URL(req.url)
    const status = searchParams.get('status')

    const quotes = await prisma.quote.findMany({
      where: status ? { status: status as any } : undefined,
      orderBy: { createdAt: 'desc' },
    })

    const assignedIds = quotes.map(q => q.assignedToId).filter(Boolean) as string[]
    const assignedUsers = assignedIds.length > 0
      ? await prisma.user.findMany({
          where: { id: { in: assignedIds } },
          select: { id: true, name: true, email: true },
        })
      : []
    const userMap = Object.fromEntries(assignedUsers.map(u => [u.id, u]))
    const enriched = quotes.map(q => ({
      ...q,
      assignedTo: q.assignedToId ? userMap[q.assignedToId] || null : null,
    }))

    return NextResponse.json(enriched)
  } catch (error) {
    return NextResponse.json({ error: 'Error fetching quotes' }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions)
    if (!session || !['ADMIN', 'WORKER'].includes(session.user.role)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const body = await req.json()

    const quote = await createQuoteWithNumber(async () => prisma.quote.create({
      data: {
        quoteNumber:            await normalQuoteNumber(body.quoteType || 'FCL', session.user.name ?? 'Admin'),
        quoteType:              body.quoteType              || 'FCL',
        tipoServicio:           body.tipoServicio           || 'Maritimo',
        validoDesde:            new Date(body.validoDesde),
        validoHasta:            new Date(body.validoHasta),
        frecuencia:             body.frecuencia             || null,
        tiempoTransito:         body.tiempoTransito         || null,
        lineaNaviera:           body.lineaNaviera           || null,
        ruta:                   body.ruta                   || null,
        cliente:                body.cliente,
        referenciasAdicionales: body.referenciasAdicionales || null,
        pesoBruto:              body.pesoBruto              ?? null,
        volumen:                body.volumen                || null,
        pesoCargable:           body.pesoCargable           ?? null,
        terminoNegociacion:     body.terminoNegociacion     || null,
        mercaderia:             body.mercaderia             || null,
        valorMercancia:         body.valorMercancia         ?? null,
        valorSeguro:            body.valorSeguro            ?? null,
        piezas:                 body.piezas                 ?? null,
        tipoEmbalaje:           body.tipoEmbalaje           || null,
        dimensiones:            body.dimensiones            || null,
        tipoContenedor:         body.tipoContenedor         || null,
        direccionRecogida:      body.direccionRecogida      || null,
        direccionEntrega:       body.direccionEntrega       || null,
        servicios:              body.servicios              ?? [],
        comentarios:            body.comentarios            || null,
        total:                  body.total                  ?? 0,
        createdById:            session.user.id             || null,
        assignedToId:           body.assignedToId           || null,
      },
    }))

    return NextResponse.json(quote, { status: 201 })
  } catch (error: any) {
    console.error('Quote POST error:', error?.message, error?.code)
    return NextResponse.json({ error: error?.message || 'Error creating quote' }, { status: 500 })
  }
}
