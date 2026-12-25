import { metric } from '@vercel/functions';
import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';

export async function POST(request: NextRequest) {
  let body: { email?: unknown; password?: unknown };
  try {
    body = (await request.json()) as { email?: unknown; password?: unknown };
  } catch {
    return NextResponse.json({ error: 'Cuerpo JSON inválido.' }, { status: 400 });
  }

  const email = typeof body.email === 'string' ? body.email.trim() : '';
  const password = typeof body.password === 'string' ? body.password : '';
  if (!email || !password) {
    return NextResponse.json(
      { error: 'Debes ingresar tu correo y contraseña.' },
      { status: 400 }
    );
  }

  try {
    const supabase = await createClient();
    const { error } = await supabase.auth.signInWithPassword({ email, password });

    if (error) {
      metric('planoa.auth.login', 1, { outcome: 'error' });
      const message =
        error.message === 'Invalid login credentials'
          ? 'Correo o contraseña incorrectos.'
          : error.message === 'Email not confirmed'
            ? 'Debes confirmar tu correo electrónico antes de iniciar sesión.'
            : error.message;
      return NextResponse.json({ error: message }, { status: 401 });
    }

    metric('planoa.auth.login', 1, { outcome: 'success' });
    return NextResponse.json({ ok: true });
  } catch (err) {
    metric('planoa.auth.login', 1, { outcome: 'server_error' });
    return NextResponse.json(
      { error: (err as Error).message || 'No se pudo iniciar sesión.' },
      { status: 500 }
    );
  }
}
