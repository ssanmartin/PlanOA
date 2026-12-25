/** Lectura y persistencia segura de preferencias y claves API (cifradas en Supabase Vault). */
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  type AIProviderId,
  getProviderInfo,
  getServerDefaultModel,
  getServerDefaultProvider,
  getServerEnvApiKey,
  isValidProvider,
  maskApiKey,
} from './catalog';

export interface UserProviderStatus {
  id: AIProviderId;
  hasUserKey: boolean;
  hasServerKey: boolean;
  configured: boolean;
  source: 'user' | 'server' | 'none';
  keyHint: string | null;
  updatedAt: string | null;
}

export interface UserAISettingsSummary {
  defaultProvider: AIProviderId;
  defaultModel: string;
  hasAnyConfiguredKey: boolean;
  providers: Record<AIProviderId, UserProviderStatus>;
}

interface RawSettingsRow {
  default_provider: string | null;
  default_model: string | null;
  openai_key_hint: string | null;
  openai_updated_at: string | null;
  anthropic_key_hint: string | null;
  anthropic_updated_at: string | null;
  google_key_hint: string | null;
  google_updated_at: string | null;
}

export async function getUserAISettingsSummary(
  supabase: SupabaseClient,
  userId: string
): Promise<UserAISettingsSummary> {
  const { data } = await supabase
    .from('user_ai_settings')
    .select(
      'default_provider, default_model, openai_key_hint, openai_updated_at, anthropic_key_hint, anthropic_updated_at, google_key_hint, google_updated_at'
    )
    .eq('user_id', userId)
    .maybeSingle();

  const row = (data as RawSettingsRow | null) ?? null;

  const defaultProvider: AIProviderId = isValidProvider(row?.default_provider)
    ? row.default_provider
    : getServerDefaultProvider();
  const defaultModel = row?.default_model?.trim() || getServerDefaultModel(defaultProvider);

  const buildStatus = (
    id: AIProviderId,
    hint: string | null,
    updatedAt: string | null
  ): UserProviderStatus => {
    const hasUserKey = Boolean(updatedAt || hint);
    const hasServerKey = Boolean(getServerEnvApiKey(id));
    const configured = hasUserKey || hasServerKey;
    const source: 'user' | 'server' | 'none' = hasUserKey
      ? 'user'
      : hasServerKey
        ? 'server'
        : 'none';
    return {
      id,
      hasUserKey,
      hasServerKey,
      configured,
      source,
      keyHint: hasUserKey ? (hint ?? '••••') : null,
      updatedAt: hasUserKey ? updatedAt : null,
    };
  };

  const providers: Record<AIProviderId, UserProviderStatus> = {
    openai: buildStatus('openai', row?.openai_key_hint ?? null, row?.openai_updated_at ?? null),
    anthropic: buildStatus(
      'anthropic',
      row?.anthropic_key_hint ?? null,
      row?.anthropic_updated_at ?? null
    ),
    google: buildStatus('google', row?.google_key_hint ?? null, row?.google_updated_at ?? null),
  };

  const hasAnyConfiguredKey =
    providers.openai.configured || providers.anthropic.configured || providers.google.configured;

  return {
    defaultProvider,
    defaultModel,
    hasAnyConfiguredKey,
    providers,
  };
}

export async function resolveProviderCredentials(
  supabase: SupabaseClient,
  userId: string,
  requestedProvider?: string | null,
  requestedModel?: string | null
): Promise<{
  provider: AIProviderId;
  model: string;
  apiKey: string | null;
  keySource: 'user' | 'server' | null;
}> {
  const { data: row } = await supabase
    .from('user_ai_settings')
    .select('default_provider, default_model')
    .eq('user_id', userId)
    .maybeSingle();

  const savedProvider: AIProviderId = isValidProvider(row?.default_provider)
    ? row.default_provider
    : getServerDefaultProvider();

  const provider: AIProviderId = isValidProvider(requestedProvider)
    ? requestedProvider
    : savedProvider;

  const model =
    requestedModel?.trim() ||
    (provider === savedProvider && row?.default_model?.trim()) ||
    getServerDefaultModel(provider);

  const { data: vaultKey, error: rpcError } = await supabase.rpc('get_user_ai_key', {
    p_provider: provider,
  });

  if (!rpcError && typeof vaultKey === 'string' && vaultKey.trim()) {
    return {
      provider,
      model,
      apiKey: vaultKey.trim(),
      keySource: 'user',
    };
  }

  const serverKey = getServerEnvApiKey(provider);
  if (serverKey) {
    return {
      provider,
      model,
      apiKey: serverKey,
      keySource: 'server',
    };
  }

  return {
    provider,
    model,
    apiKey: null,
    keySource: null,
  };
}

export async function saveUserDefaults(
  supabase: SupabaseClient,
  userId: string,
  provider: AIProviderId,
  model?: string | null
): Promise<void> {
  const info = getProviderInfo(provider);
  const resolvedModel = model?.trim() || info.defaultModel;

  const { error } = await supabase.from('user_ai_settings').upsert(
    {
      user_id: userId,
      default_provider: provider,
      default_model: resolvedModel,
    },
    { onConflict: 'user_id' }
  );
  if (error) {
    throw new Error(`No se pudieron guardar las preferencias: ${error.message}`);
  }
}

export async function saveUserProviderKey(
  supabase: SupabaseClient,
  provider: AIProviderId,
  apiKey: string
): Promise<void> {
  const trimmed = apiKey.trim();
  if (!trimmed) {
    throw new Error('La clave API no puede estar vacía.');
  }
  const hint = maskApiKey(trimmed);
  const { error } = await supabase.rpc('save_user_ai_key', {
    p_provider: provider,
    p_api_key: trimmed,
    p_hint: hint,
  });
  if (error) {
    throw new Error(`No se pudo guardar la clave de ${getProviderInfo(provider).name}: ${error.message}`);
  }
}

export async function deleteUserProviderKey(
  supabase: SupabaseClient,
  provider: AIProviderId
): Promise<void> {
  const { error } = await supabase.rpc('delete_user_ai_key', {
    p_provider: provider,
  });
  if (error) {
    throw new Error(`No se pudo eliminar la clave de ${getProviderInfo(provider).name}: ${error.message}`);
  }
}
