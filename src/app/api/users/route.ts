import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth-options'
import { prisma } from '@/lib/prisma'
import { isSuperAdmin } from '@/lib/permissions'
import * as bcrypt from 'bcryptjs'

// GET - List all users (Admin only)
export async function GET() {
  try {
    const session = await getServerSession(authOptions)

    if (!session || !session.user?.id) {
      return NextResponse.json({ error: 'No autorizado' }, { status: 401 })
    }

    // Workers only need the client list to assign quotes — nothing else.
    if (session.user.role === 'WORKER') {
      const clients = await prisma.user.findMany({
        where: { isActive: true, role: { in: ['BUSINESS_USER', 'CUSTOMER_USER'] } },
        select: { id: true, name: true, email: true, role: true, isActive: true },
        orderBy: { name: 'asc' },
      })
      return NextResponse.json(clients)
    }

    // Check if user is admin
    if (session.user.role !== 'ADMIN') {
      return NextResponse.json({ error: 'Acceso denegado' }, { status: 403 })
    }

    const users = await prisma.user.findMany({
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        role: true,
        companyId: true,
        mailbox: true,
        address: true,
        ruc_id: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
        company: {
          select: {
            id: true,
            name: true,
          },
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
    })

    return NextResponse.json(users)
  } catch (error) {
    console.error('Error fetching users:', error)
    return NextResponse.json(
      { error: 'Error al obtener usuarios' },
      { status: 500 }
    )
  }
}

// POST - Create new user (Admin only)
export async function POST(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions)

    if (!session || !session.user?.id) {
      return NextResponse.json({ error: 'No autorizado' }, { status: 401 })
    }

    // Check if user is admin
    if (session.user.role !== 'ADMIN') {
      return NextResponse.json({ error: 'Acceso denegado' }, { status: 403 })
    }

    const body = await request.json()
    const { name, email, phone, role, companyId, password, mailbox, address, ruc_id } = body

    // Validate required fields
    if (!name || !email || !role) {
      return NextResponse.json(
        { error: 'Nombre, email y rol son requeridos' },
        { status: 400 }
      )
    }

    // Only the super-admin may create ADMIN users.
    if (role === 'ADMIN' && !isSuperAdmin(session.user.email)) {
      return NextResponse.json(
        { error: 'Solo el administrador principal puede crear usuarios ADMIN' },
        { status: 403 }
      )
    }

    // Check if email already exists
    const existingUser = await prisma.user.findUnique({
      where: { email },
    })

    if (existingUser) {
      return NextResponse.json(
        { error: 'El email ya está registrado' },
        { status: 400 }
      )
    }

    // Generate default password if not provided
    const defaultPassword = password || 'ChangeMe123!'
    const hashedPassword = await bcrypt.hash(defaultPassword, 10)

    // Create user
    const user = await prisma.user.create({
      data: {
        name,
        email,
        phone: phone ? phone : null,
        role,
        companyId: companyId ? companyId : null,
        password: hashedPassword,
        mailbox: mailbox ? mailbox : null,
        address: address ? address : null,
        ruc_id: ruc_id ? ruc_id : null,
        isActive: true,
      },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        role: true,
        companyId: true,
        mailbox: true,
        address: true,
        ruc_id: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
        company: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    })

    return NextResponse.json(user, { status: 201 })
  } catch (error) {
    console.error('Error creating user:', error)
    return NextResponse.json(
      { error: 'Error al crear usuario' },
      { status: 500 }
    )
  }
}
