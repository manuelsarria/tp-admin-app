export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth-options'
import { createQuoteWithNumber, fastQuoteNumber } from '@/lib/quoteNumber'

/**
 * POST /api/fast-quotes/[id]/duplicate — copia una fast quote para otro cliente.
 *
 * Igual que en las cotizaciones normales: se copia todo menos el cliente y la
 * dirección, que es lo que cambia. La copia nace como borrador y con número
 * nuevo. Aquí la vigencia son días desde la creación (`validezTarifa`), así que
 * la copia arranca su propio plazo sola.
 */
export async function POST(_req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const session = await getServerSession(authOptions)
    if (!session || !['ADMIN', 'WORKER'].includes(session.user.role)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const original = await prisma.fastQuote.findUnique({ where: { id: params.id } })
    if (!original) return NextResponse.json({ error: 'No encontrada' }, { status: 404 })

    const copia = await createQuoteWithNumber(async () => prisma.fastQuote.create({
      data: {
        quoteNumber: await fastQuoteNumber(session.user.name ?? 'Admin'),
        status: 'DRAFT',

        // El cliente y su dirección NO se copian: es lo que cambia.
        cliente: '',
        direccion: null,

        medidaLargo: original.medidaLargo,
        medidaAncho: original.medidaAncho,
        medidaAlto: original.medidaAlto,
        tipoCarga: original.tipoCarga,
        tipoEnvio: original.tipoEnvio,
        cbmFt3: original.cbmFt3,
        unidadVolumen: original.unidadVolumen,
        tiempoTransito: original.tiempoTransito,
        validezTarifa: original.validezTarifa,
        peso: original.peso,

        flete: original.flete,
        extraManejo: original.extraManejo,
        entregaPanama: original.entregaPanama,
        descuento: original.descuento,

        comentarios: original.comentarios,
        items: original.items ?? undefined,
        total: original.total,

        createdById: session.user.id || null,
      },
    }))

    return NextResponse.json(copia, { status: 201 })
  } catch (error: any) {
    console.error('POST /api/fast-quotes/[id]/duplicate error:', error)
    return NextResponse.json({ error: error?.message || 'Error al duplicar' }, { status: 500 })
  }
}
