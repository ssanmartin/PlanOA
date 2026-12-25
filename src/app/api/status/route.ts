import { metric } from '@vercel/functions';
import {
  AI_PROVIDER_LIST,
  type AIProviderId,
  getServerEnvApiKey,
} from '@/lib/ai/catalog';
import { getUserAISettingsSummary } from '@/lib/ai/settings';
import {
  getDefaultModel,
  getDefaultProvider,
  isOpenAIConfigured,
  leerConfiguracion,
} from '@/lib/engine/config';
import { AVAILABLE_MODELS } from '@/lib/engine/types';
import { getAuthenticatedUser } from '@/lib/supabase/server';

export async function GET() {
  const config = leerConfiguracion();
  let defaultProvider: AIProviderId = getDefaultProvider();
  let defaultModel = getDefaultModel(defaultProvider);
  let configuredProviders: Record<AIProviderId, boolean> = {
    openai: Boolean(getServerEnvApiKey('openai')),
    anthropic: Boolean(getServerEnvApiKey('anthropic')),
    google: Boolean(getServerEnvApiKey('google')),
  };

  try {
    const { supabase, user } = await getAuthenticatedUser();
    if (user) {
      const summary = await getUserAISettingsSummary(supabase, user.id);
      defaultProvider = summary.defaultProvider;
      defaultModel = summary.defaultModel;
      configuredProviders = {
        openai: summary.providers.openai.configured,
        anthropic: summary.providers.anthropic.configured,
        google: summary.providers.google.configured,
      };
    }
  } catch {
    // Public status endpoint must still respond when unauthenticated or without cookies
  }

  const aiConfigured =
    configuredProviders.openai || configuredProviders.anthropic || configuredProviders.google;

  metric('planoa.status.checked', 1);
  return Response.json({
    version: config.version,
    defaultProvider,
    defaultModel,
    aiConfigured,
    openaiConfigured: isOpenAIConfigured() || configuredProviders.openai,
    configuredProviders,
    providers: AI_PROVIDER_LIST,
    availableModels: AVAILABLE_MODELS,
    zonaHoraria: config.zona_horaria,
    maxOutputTokens: config.max_output_tokens,
  });
}
