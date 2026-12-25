import fs from 'node:fs';
import path from 'node:path';
import {
  type AIProviderId,
  getServerDefaultModel,
  getServerDefaultProvider,
  getServerEnvApiKey,
  isValidProvider,
} from '@/lib/ai/catalog';
import type { ConfiguracionPlanOA } from './types';

export function getDataDir(): string {
  return path.resolve(process.cwd(), 'data');
}

let cachedConfig: ConfiguracionPlanOA | null = null;

export function leerConfiguracion(): ConfiguracionPlanOA {
  if (cachedConfig) return cachedConfig;
  const cfgPath = path.join(getDataDir(), 'config', 'configuracion.json');
  const raw = fs.readFileSync(cfgPath, 'utf-8');
  cachedConfig = JSON.parse(raw) as ConfiguracionPlanOA;
  return cachedConfig;
}

export function getDefaultProvider(): AIProviderId {
  const cfg = leerConfiguracion();
  const envProv = process.env.AI_DEFAULT_PROVIDER?.trim().toLowerCase();
  if (isValidProvider(envProv)) return envProv;
  if (isValidProvider(cfg.proveedor)) return cfg.proveedor;
  return getServerDefaultProvider();
}

export function getDefaultModel(provider?: AIProviderId): string {
  const p = provider ?? getDefaultProvider();
  if (p === 'openai') {
    return process.env.OPENAI_MODEL?.trim() || leerConfiguracion().modelo || getServerDefaultModel('openai');
  }
  return getServerDefaultModel(p);
}

export function isOpenAIConfigured(): boolean {
  return Boolean(getServerEnvApiKey('openai'));
}

export function isAnyServerAIConfigured(): boolean {
  return Boolean(
    getServerEnvApiKey('openai') ||
      getServerEnvApiKey('anthropic') ||
      getServerEnvApiKey('google')
  );
}
