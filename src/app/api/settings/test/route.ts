import { metric } from '@vercel/functions';
import { NextResponse, type NextRequest } from 'next/server';
import { isValidProvider } from '@/lib/ai/catalog';
import { formatProviderError, testProviderConnection } from '@/lib/ai/providers';
import { resolveProviderCredentials } from '@/lib/ai/settings';
import { getAuthenticatedUser } from '@/lib/supabase/server';

export async function POST(request: NextRequest) {
  const { supabase, user } = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json({ error: 'Debes iniciar sesión.' }, { status: 401 });
  }

  let body: { provider?: unknown; apiKey?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: 'Cuerpo JSON inválido.' }, { status: 400 });
  }

  if (!isValidProvider(body.provider)) {
    return NextResponse.json(
      { error: 'Proveedor inválido. Usa openai, anthropic o google.' },
      { status: 400 }
    );
  }
  const provider = body.provider;

  try {
    const providedKey = typeof body.apiKey === 'string' ? body.apiKey.trim() : '';
    let apiKey = providedKey;

    if (!apiKey) {
      const resolved = await resolveProviderCredentials(supabase, user.id, provider);
      apiKey = resolved.apiKey ?? '';
    }

    if (!apiKey) {
      metric('planoa.settings.tested', 1, { provider, outcome: 'missing_key' });
      return NextResponse.json(
        { error: 'No hay clave API ingresada ni guardada para este proveedor.' },
        { status: 400 }
      );
    }

    const result = await testProviderConnection({ provider, apiKey });
    metric('planoa.settings.tested', 1, { provider, outcome: 'success' });
    return NextResponse.json(result);
  } catch (err) {
    metric('planoa.settings.tested', 1, { provider, outcome: 'error' });
    return NextResponse.json(
      { ok: false, error: formatProviderError(provider, err) },
      { status: 400 }
    );
  }
}
