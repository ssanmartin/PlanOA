import { metric } from '@vercel/functions';
import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';

function resolveOrigin(request: NextRequest): string {
  const proto = request.headers.get('x-forwarded-proto');
  const host = request.headers.get('x-forwarded-host') || request.headers.get('host');
  if (proto && host) {
    return `${proto}://${host}`;
  }
  return request.nextUrl.origin;
}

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
  if (password.length < 6) {
    return NextResponse.json(
      { error: 'La contraseña debe tener al menos 6 caracteres.' },
      { status: 400 }
    );
  }

  try {
    const supabase = await createClient();
    const origin = resolveOrigin(request);
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: `${origin}/auth/confirm`,
      },
    });

    if (error) {
      metric('planoa.auth.signup', 1, { outcome: 'error' });
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    metric('planoa.auth.signup', 1, { outcome: 'success' });
    return NextResponse.json({ ok: true, hasSession: Boolean(data.session) });
  } catch (err) {
    metric('planoa.auth.signup', 1, { outcome: 'server_error' });
    return NextResponse.json(
      { error: (err as Error).message || 'No se pudo crear la cuenta.' },
      { status: 500 }
    );
  }
}
