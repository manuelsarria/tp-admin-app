import { NextResponse } from 'next/server'
import { getToken } from 'next-auth/jwt'
import type { NextRequest } from 'next/server'

/**
 * Candado general de la app. Vive en src/ porque el proyecto usa src/app: el
 * middleware.ts de la raíz era ignorado por Next y la API quedaba abierta sin
 * sesión (2026-12-15: /api/cargos y /api/debug/* entregaban datos a cualquiera).
 *
 * Regla: toda /api/* exige sesión, salvo esta lista. Las de la lista se
 * protegen solas (llave, token, Bearer CRON_SECRET) o son parte del login.
 */
const PUBLIC_API_EXACT = new Set([
  '/api/cargos/tracking', // sitio público (tp-app) — valida su propio parámetro
  '/api/tracking', // sitio público — apiKey
  '/api/hbl-validate',
  '/api/warehouses',
  '/api/appointments',
  '/api/appointments/available-slots',
  '/api/appointments/upload-proof',
  '/api/leaderboard', // token o x-screen-password
  '/api/leaderboard/combined', // pantalla de la oficina — x-screen-password
  '/api/2fa/check', // antes del login
  '/api/2fa/login-verify', // antes del login
])
const PUBLIC_API_PREFIXES = ['/api/auth/', '/api/cron/']

function isPublicApi(pathname: string) {
  const path = pathname.replace(/\/+$/, '')
  return PUBLIC_API_EXACT.has(path) || PUBLIC_API_PREFIXES.some(p => path.startsWith(p))
}

export async function middleware(request: NextRequest) {
  const token = await getToken({ req: request, secret: process.env.NEXTAUTH_SECRET })
  const isAuth = !!token
  const path = request.nextUrl.pathname
  const isAuthPage = path === '/'
  const isDashboard = path.startsWith('/dashboard')
  const isFinance = path.startsWith('/dashboard/finanzas') || path.startsWith('/api/finanzas')

  if (path.startsWith('/api/') && !isAuth && !isPublicApi(path)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  if (isDashboard && !isAuth) {
    return NextResponse.redirect(new URL('/', request.url))
  }

  // Finanzas personales — lista de dueños (el PIN y los chequeos finos están
  // en las rutas vía lib/finance-auth.ts).
  if (isFinance) {
    const email = (token?.email as string | undefined)?.trim().toLowerCase()
    const ownersRaw = process.env.FINANCE_OWNER_EMAILS || 'manuell.sarria@gmail.com,andrea.munoz@gmail.com'
    const owners = ownersRaw.split(',').map(e => e.trim().toLowerCase()).filter(Boolean)
    if (!isAuth || !email || !owners.includes(email)) {
      if (path.startsWith('/api/')) return NextResponse.json({ error: 'No autorizado' }, { status: 403 })
      return NextResponse.redirect(new URL('/dashboard', request.url))
    }
  }

  if (isAuthPage && isAuth) {
    return NextResponse.redirect(new URL('/dashboard', request.url))
  }

  return NextResponse.next()
}

export const config = {
  // Todo menos estáticos de Next y el favicon. /rastreo y /pantalla son
  // páginas públicas: no están bajo /dashboard, así que pasan.
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
}
