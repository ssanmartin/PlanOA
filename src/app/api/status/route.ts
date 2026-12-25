import { metric } from '@vercel/functions';
import { getDefaultModel, isOpenAIConfigured, leerConfiguracion } from '@/lib/engine/config';
import { AVAILABLE_MODELS } from '@/lib/engine/types';

export async function GET() {
  const config = leerConfiguracion();
  metric('planoa.status.checked', 1);
  return Response.json({
    version: config.version,
    openaiConfigured: isOpenAIConfigured(),
    defaultModel: getDefaultModel(),
    availableModels: AVAILABLE_MODELS,
    zonaHoraria: config.zona_horaria,
    maxOutputTokens: config.max_output_tokens,
  });
}
