import fs from 'node:fs';
import path from 'node:path';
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

export function getDefaultModel(): string {
  return process.env.OPENAI_MODEL?.trim() || leerConfiguracion().modelo;
}

export function isOpenAIConfigured(): boolean {
  return Boolean(process.env.OPENAI_API_KEY?.trim());
}
