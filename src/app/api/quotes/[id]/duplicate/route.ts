export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth-options'
import { createQuoteWithNumber, normalQuoteNumber } from '@/lib/quoteNumber'

/**
 * POST /api/quotes/[id]/duplicate — copia una cotización para otro cliente.
 *
 * Se copia todo menos el cliente: la duplicación existe justamente para
 * cotizarle lo mismo a alguien distinto, así que ese campo queda vacío y hay
 * que llenarlo antes de enviar.
 *
 * La copia nace como borrador, con número nuevo, y la vigencia se corre a
 * partir de hoy manteniendo los mismos días: si se copiara tal cual, una
 * cotización vieja nacería vencida.
 */
export async function POST(_req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const session = await getServerSession(authOptions)
    if (!session || !['ADMIN', 'WORKER'].includes(session.user.role)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const original = await prisma.quote.findUnique({ where: { id: params.id } })
    if (!original) return NextResponse.json({ error: 'No encontrada' }, { status: 404 })

    const diasVigencia = Math.max(
      1,
      Math.round(
        (original.validoHasta.getTime() - original.validoDesde.getTime()) / 86_400_000
      ) || 1
    )
    const validoDesde = new Date()
    const validoHasta = new Date(validoDesde.getTime() + diasVigencia * 86_400_000)

    const copia = await createQuoteWithNumber(async () => prisma.quote.create({
      data: {
        quoteNumber: await normalQuoteNumber(original.quoteType as 'LCL' | 'FCL', session.user.name ?? 'Admin'),
        quoteType: original.quoteType,
        status: 'DRAFT',

        tipoServicio: original.tipoServicio,
        validoDesde,
        validoHasta,
        frecuencia: original.frecuencia,
        tiempoTransito: original.tiempoTransito,
        lineaNaviera: original.lineaNaviera,
        ruta: original.ruta,

        // El cliente NO se copia: es lo único que cambia entre las dos.
        cliente: '',

        referenciasAdicionales: original.referenciasAdicionales,
        pesoBruto: original.pesoBruto,
        volumen: original.volumen,
        pesoCargable: original.pesoCargable,
        terminoNegociacion: original.terminoNegociacion,
        mercaderia: original.mercaderia,
        valorMercancia: original.valorMercancia,
        valorSeguro: original.valorSeguro,
        piezas: original.piezas,
        tipoEmbalaje: original.tipoEmbalaje,
        dimensiones: original.dimensiones,
        tipoContenedor: original.tipoContenedor,
        direccionRecogida: original.direccionRecogida,
        direccionEntrega: original.direccionEntrega,

        servicios: original.servicios ?? [],
        comentarios: original.comentarios,
        total: original.total,

        createdById: session.user.id || null,
      },
    }))

    return NextResponse.json(copia, { status: 201 })
  } catch (error: any) {
    console.error('POST /api/quotes/[id]/duplicate error:', error)
    return NextResponse.json({ error: error?.message || 'Error al duplicar' }, { status: 500 })
  }
}
