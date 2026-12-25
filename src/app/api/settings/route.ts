import { metric } from '@vercel/functions';
import { NextResponse, type NextRequest } from 'next/server';
import { AI_PROVIDER_LIST, isValidProvider, type AIProviderId } from '@/lib/ai/catalog';
import {
  deleteUserProviderKey,
  getUserAISettingsSummary,
  saveUserDefaults,
  saveUserProviderKey,
} from '@/lib/ai/settings';
import { getAuthenticatedUser } from '@/lib/supabase/server';

export async function GET() {
  const { supabase, user } = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json({ error: 'Debes iniciar sesión.' }, { status: 401 });
  }

  try {
    const settings = await getUserAISettingsSummary(supabase, user.id);
    return NextResponse.json({
      settings,
      providersCatalog: AI_PROVIDER_LIST,
    });
  } catch (err) {
    return NextResponse.json(
      { error: (err as Error).message || 'No se pudo cargar la configuración de IA.' },
      { status: 500 }
    );
  }
}

export async function PUT(request: NextRequest) {
  const { supabase, user } = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json({ error: 'Debes iniciar sesión.' }, { status: 401 });
  }

  let body: {
    defaultProvider?: unknown;
    defaultModel?: unknown;
    keys?: Partial<Record<AIProviderId, string | null>>;
  };

  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: 'Cuerpo JSON inválido.' }, { status: 400 });
  }

  try {
    let updatedProvider: string | undefined;

    if (body.defaultProvider !== undefined) {
      if (!isValidProvider(body.defaultProvider)) {
        return NextResponse.json(
          { error: 'Proveedor inválido. Usa openai, anthropic o google.' },
          { status: 400 }
        );
      }
      const model = typeof body.defaultModel === 'string' ? body.defaultModel.trim() : null;
      await saveUserDefaults(supabase, user.id, body.defaultProvider, model);
      updatedProvider = body.defaultProvider;
    }

    if (body.keys && typeof body.keys === 'object') {
      for (const provider of ['openai', 'anthropic', 'google'] as const) {
        if (!Object.prototype.hasOwnProperty.call(body.keys, provider)) continue;
        const val = body.keys[provider];
        if (val === undefined) continue;
        if (val === null) {
          await deleteUserProviderKey(supabase, provider);
          updatedProvider = updatedProvider ?? provider;
        } else if (typeof val === 'string') {
          const trimmed = val.trim();
          if (!trimmed) {
            return NextResponse.json(
              { error: `La clave de ${provider} no puede estar vacía.` },
              { status: 400 }
            );
          }
          await saveUserProviderKey(supabase, provider, trimmed);
          updatedProvider = updatedProvider ?? provider;
        }
      }
    }

    const settings = await getUserAISettingsSummary(supabase, user.id);
    metric('planoa.settings.updated', 1, { provider: updatedProvider ?? settings.defaultProvider });

    return NextResponse.json({
      ok: true,
      settings,
      providersCatalog: AI_PROVIDER_LIST,
    });
  } catch (err) {
    return NextResponse.json(
      { error: (err as Error).message || 'No se pudo guardar la configuración.' },
      { status: 400 }
    );
  }
}
