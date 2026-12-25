/** Catálogo de proveedores de IA (OpenAI, Anthropic Claude, Google Gemini) y modelos estado del arte (diciembre 2026). */

export type AIProviderId = 'openai' | 'anthropic' | 'google';

export interface AIModelOption {
  id: string;
  label: string;
  tier: string;
  contextWindow: string;
  description: string;
  recommended?: boolean;
}

export interface AIProviderInfo {
  id: AIProviderId;
  name: string;
  shortName: string;
  vendor: string;
  apiLabel: string;
  defaultModel: string;
  keyPlaceholder: string;
  keyUrl: string;
  envVarNames: string[];
  models: AIModelOption[];
}

export const AI_PROVIDERS: Record<AIProviderId, AIProviderInfo> = {
  openai: {
    id: 'openai',
    name: 'OpenAI',
    shortName: 'OpenAI',
    vendor: 'OpenAI',
    apiLabel: 'Responses API',
    defaultModel: 'gpt-6.2-sol',
    keyPlaceholder: 'sk-proj-...',
    keyUrl: 'https://platform.openai.com/api-keys',
    envVarNames: ['OPENAI_API_KEY'],
    models: [
      {
        id: 'gpt-6.3-astra',
        label: 'GPT-6.3 Astra',
        tier: 'Flagship',
        contextWindow: '1,05M ctx',
        description: 'Máximo razonamiento y profundidad pedagógica.',
      },
      {
        id: 'gpt-6.2-sol',
        label: 'GPT-6.2 Sol',
        tier: 'Recomendado',
        contextWindow: '1,05M ctx',
        description: 'Equilibrio óptimo entre calidad, velocidad y costo.',
        recommended: true,
      },
      {
        id: 'gpt-6.1-terra',
        label: 'GPT-6.1 Terra',
        tier: 'Rápido',
        contextWindow: '1,05M ctx',
        description: 'Redacción clara, natural y eficiente.',
      },
      {
        id: 'gpt-6-luna',
        label: 'GPT-6 Luna',
        tier: 'Económico',
        contextWindow: '1,05M ctx',
        description: 'Alto volumen y menor costo por ruta.',
      },
      {
        id: 'gpt-5.4',
        label: 'GPT-5.4',
        tier: 'Anterior',
        contextWindow: '1,05M ctx',
        description: 'Generación previa para compatibilidad.',
      },
    ],
  },
  anthropic: {
    id: 'anthropic',
    name: 'Anthropic (Claude)',
    shortName: 'Claude',
    vendor: 'Anthropic',
    apiLabel: 'Messages API',
    defaultModel: 'claude-sonnet-5-6',
    keyPlaceholder: 'sk-ant-api03-...',
    keyUrl: 'https://console.anthropic.com/settings/keys',
    envVarNames: ['ANTHROPIC_API_KEY'],
    models: [
      {
        id: 'claude-sonnet-5-6',
        label: 'Claude Sonnet 5.6',
        tier: 'Recomendado',
        contextWindow: '1M ctx',
        description: 'Mejor combinación de velocidad e inteligencia.',
        recommended: true,
      },
      {
        id: 'claude-opus-5-6',
        label: 'Claude Opus 5.6',
        tier: 'Flagship',
        contextWindow: '1M ctx',
        description: 'Máxima profundidad pedagógica y razonamiento.',
      },
      {
        id: 'claude-fable-5-2',
        label: 'Claude Fable 5.2',
        tier: 'Razonamiento',
        contextWindow: '1M ctx',
        description: 'Diseñado para tareas exigentes de largo horizonte.',
      },
      {
        id: 'claude-haiku-5-5',
        label: 'Claude Haiku 5.5',
        tier: 'Económico',
        contextWindow: '1M ctx',
        description: 'Respuesta rápida y bajo costo para alto volumen.',
      },
    ],
  },
  google: {
    id: 'google',
    name: 'Google (Gemini)',
    shortName: 'Gemini',
    vendor: 'Google AI Studio',
    apiLabel: 'Gemini API',
    defaultModel: 'gemini-helium',
    keyPlaceholder: 'AIza...',
    keyUrl: 'https://aistudio.google.com/apikey',
    envVarNames: ['GEMINI_API_KEY', 'GOOGLE_GENERATIVE_AI_API_KEY', 'GOOGLE_API_KEY'],
    models: [
      {
        id: 'gemini-helium',
        label: 'Gemini Helium',
        tier: 'Recomendado',
        contextWindow: '1M ctx',
        description: 'Inteligencia rápida y eficiente para uso general.',
        recommended: true,
      },
      {
        id: 'gemini-4-neon',
        label: 'Gemini 4 Neon',
        tier: 'Frontera rápida',
        contextWindow: '1M ctx',
        description: 'Nivel frontera con rápida finalización de tareas complejas.',
      },
      {
        id: 'gemini-4-carbon',
        label: 'Gemini 4 Carbon',
        tier: 'Flagship',
        contextWindow: '1M ctx',
        description: 'Máxima capacidad de razonamiento multimodal.',
      },
      {
        id: 'gemini-4-hydrogen',
        label: 'Gemini 4 Hydrogen',
        tier: 'Equilibrado',
        contextWindow: '1M ctx',
        description: 'Compatible con nivel gratuito y pago.',
      },
      {
        id: 'gemini-3.5-flash-lite',
        label: 'Gemini 3.5 Flash-Lite',
        tier: 'Económico',
        contextWindow: '1M ctx',
        description: 'Máxima velocidad y el menor costo por token.',
      },
    ],
  },
};

export const AI_PROVIDER_LIST: AIProviderInfo[] = [
  AI_PROVIDERS.openai,
  AI_PROVIDERS.anthropic,
  AI_PROVIDERS.google,
];

export function isValidProvider(value: unknown): value is AIProviderId {
  return value === 'openai' || value === 'anthropic' || value === 'google';
}

export function getProviderInfo(provider: AIProviderId): AIProviderInfo {
  return AI_PROVIDERS[provider];
}

export function getServerEnvApiKey(provider: AIProviderId): string | null {
  const vars = AI_PROVIDERS[provider].envVarNames;
  for (const name of vars) {
    const val = process.env[name]?.trim();
    if (val) return val;
  }
  return null;
}

export function getServerDefaultProvider(): AIProviderId {
  const envProv = process.env.AI_DEFAULT_PROVIDER?.trim().toLowerCase();
  if (isValidProvider(envProv)) return envProv;
  return 'openai';
}

export function getServerDefaultModel(provider: AIProviderId): string {
  if (provider === 'openai') {
    return process.env.OPENAI_MODEL?.trim() || AI_PROVIDERS.openai.defaultModel;
  }
  if (provider === 'anthropic') {
    return process.env.ANTHROPIC_MODEL?.trim() || AI_PROVIDERS.anthropic.defaultModel;
  }
  return process.env.GEMINI_MODEL?.trim() || AI_PROVIDERS.google.defaultModel;
}

/** Genera una pista visual segura de una clave API sin exponer su cuerpo secreto. */
export function maskApiKey(rawKey: string): string {
  const trimmed = rawKey.trim();
  if (trimmed.length <= 12) return '••••';
  const last4 = trimmed.slice(-4);
  const matchPrefix = /^(sk-ant-api\d+-|sk-ant-|sk-proj-|sk-svcacct-|sk-|AIza)/.exec(trimmed);
  const prefix = matchPrefix ? matchPrefix[1] : trimmed.slice(0, 4);
  return `${prefix}…${last4}`;
}
