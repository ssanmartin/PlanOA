/** Ejecución unificada de streaming estructurado y detección de modelos para OpenAI, Anthropic y Google Gemini. */
import Anthropic from '@anthropic-ai/sdk';
import { GoogleGenAI } from '@google/genai';
import OpenAI from 'openai';
import { type AIProviderId, getProviderInfo } from './catalog';
import { adaptSchemaForAnthropic, adaptSchemaForGoogle, extractJsonText } from './schema-adapters';

export interface NormalizedUsage {
  input_tokens: number | null;
  output_tokens: number | null;
  total_tokens: number | null;
}

export interface StructuredGenerationResult {
  text: string;
  responseId: string | null;
  usage: NormalizedUsage | null;
}

export interface StructuredGenerationParams {
  provider: AIProviderId;
  apiKey: string;
  model: string;
  instructions: string;
  inputJson: string;
  schema: Record<string, unknown>;
  maxOutputTokens: number;
  timeoutSeconds: number;
  onDelta: (delta: string) => void;
}

export interface DetectedModelOption {
  id: string;
  label?: string;
}

export interface ProviderConnectionTestResult {
  ok: true;
  provider: AIProviderId;
  totalModels: number;
  models: DetectedModelOption[];
}

export function formatProviderError(provider: AIProviderId, err: unknown): string {
  const info = getProviderInfo(provider);
  const rawMessage = err instanceof Error ? err.message : String(err ?? 'Error desconocido.');
  const status = (err as { status?: number; statusCode?: number } | null)?.status ??
    (err as { status?: number; statusCode?: number } | null)?.statusCode;
  const lower = rawMessage.toLowerCase();

  if (status === 401 || lower.includes('invalid api key') || lower.includes('api_key_invalid') || lower.includes('authentication')) {
    return `Clave API inválida o rechazada por ${info.name}. Revisa la clave en Configuración → Claves API.`;
  }
  if (status === 403 || lower.includes('permission') || lower.includes('forbidden')) {
    return `Acceso denegado por ${info.name} (HTTP 403). Verifica permisos del proyecto o facturación en ${info.vendor}.`;
  }
  if (status === 404 || lower.includes('model_not_found') || lower.includes('not found')) {
    return `Modelo no encontrado o no habilitado para tu clave en ${info.name}. Prueba "Probar y detectar modelos" en Configuración.`;
  }
  if (status === 429 || lower.includes('rate limit') || lower.includes('quota') || lower.includes('resource_exhausted')) {
    return `Límite de cuota o tasa alcanzado en ${info.name} (HTTP 429). Espera unos segundos o revisa tu plan en ${info.vendor}.`;
  }
  if (lower.includes('timeout') || lower.includes('timed out') || lower.includes('aborted')) {
    return `Tiempo de espera agotado al conectar con ${info.name}. Intenta con un modelo más rápido o menos OA.`;
  }
  return `${info.name}: ${rawMessage}`;
}

export async function generateStructuredRoute(
  params: StructuredGenerationParams
): Promise<StructuredGenerationResult> {
  const { provider, apiKey, model, instructions, inputJson, schema, maxOutputTokens, timeoutSeconds, onDelta } = params;

  if (provider === 'openai') {
    const client = new OpenAI({
      apiKey,
      timeout: timeoutSeconds * 1000,
      maxRetries: 0,
    });

    const responseStream = client.responses.stream({
      model,
      instructions,
      input: inputJson,
      text: {
        format: {
          type: 'json_schema',
          name: 'ruta_de_aprendizaje',
          strict: true,
          schema,
        },
      },
      max_output_tokens: maxOutputTokens,
    });

    let bufferText = '';
    for await (const event of responseStream) {
      if (event.type === 'response.output_text.delta') {
        const delta = (event as { delta?: string }).delta ?? '';
        if (delta) {
          bufferText += delta;
          onDelta(delta);
        }
      }
    }

    const finalResponse = await responseStream.finalResponse();
    if (finalResponse.status !== 'completed') {
      throw new Error(
        `Respuesta ${finalResponse.status}: ${JSON.stringify(finalResponse.incomplete_details ?? null)}`
      );
    }

    for (const el of finalResponse.output ?? []) {
      if (el.type === 'message' && Array.isArray(el.content)) {
        for (const c of el.content) {
          if (c.type === 'refusal') {
            throw new Error(`Solicitud rechazada: ${c.refusal}`);
          }
        }
      }
    }

    const rawText = finalResponse.output_text || bufferText;
    const text = extractJsonText(rawText);
    if (!text) {
      throw new Error('No se recibió texto estructurado desde OpenAI.');
    }

    const u = finalResponse.usage;
    return {
      text,
      responseId: finalResponse.id ?? null,
      usage: u
        ? {
            input_tokens: typeof u.input_tokens === 'number' ? u.input_tokens : null,
            output_tokens: typeof u.output_tokens === 'number' ? u.output_tokens : null,
            total_tokens: typeof u.total_tokens === 'number' ? u.total_tokens : null,
          }
        : null,
    };
  }

  if (provider === 'anthropic') {
    const client = new Anthropic({
      apiKey,
      timeout: timeoutSeconds * 1000,
      maxRetries: 0,
    });

    const adaptedSchema = adaptSchemaForAnthropic(schema);

    // Anthropic API 2026-10-21 removes temperature/top_p/top_k; do NOT send them.
    const messageStream = client.messages.stream({
      model,
      max_tokens: maxOutputTokens,
      system: instructions,
      messages: [{ role: 'user', content: inputJson }],
      output_config: {
        format: {
          type: 'json_schema',
          schema: adaptedSchema,
        },
      },
    });

    let bufferText = '';
    for await (const event of messageStream) {
      if (
        event.type === 'content_block_delta' &&
        event.delta &&
        event.delta.type === 'text_delta'
      ) {
        const delta = event.delta.text ?? '';
        if (delta) {
          bufferText += delta;
          onDelta(delta);
        }
      }
    }

    const finalMessage = await messageStream.finalMessage();
    const stopReason = finalMessage.stop_reason;

    if (stopReason === 'refusal') {
      throw new Error('Anthropic Claude rechazó la solicitud por políticas de seguridad.');
    }
    if (stopReason === 'max_tokens') {
      throw new Error(
        `La respuesta alcanzó el límite máximo de tokens (${maxOutputTokens}). Reduce la cantidad de OA o ejercicios e intenta nuevamente.`
      );
    }
    if (stopReason === 'schema_enforcement_failed') {
      throw new Error(
        'Claude no logró ajustarse estrictamente al esquema JSON de la ruta. Intenta con claude-sonnet-5-6 o claude-opus-5-6.'
      );
    }

    const blocksText = (finalMessage.content ?? [])
      .filter((b): b is { type: 'text'; text: string; citations: null } => b.type === 'text')
      .map((b) => b.text)
      .join('');

    const text = extractJsonText(blocksText || bufferText);
    if (!text) {
      throw new Error('No se recibió texto estructurado desde Anthropic Claude.');
    }

    const u = finalMessage.usage;
    const inputTokens = typeof u?.input_tokens === 'number' ? u.input_tokens : null;
    const outputTokens = typeof u?.output_tokens === 'number' ? u.output_tokens : null;
    return {
      text,
      responseId: finalMessage.id ?? null,
      usage: u
        ? {
            input_tokens: inputTokens,
            output_tokens: outputTokens,
            total_tokens:
              inputTokens !== null && outputTokens !== null ? inputTokens + outputTokens : null,
          }
        : null,
    };
  }

  // Google Gemini
  const ai = new GoogleGenAI({ apiKey });
  const adaptedSchema = adaptSchemaForGoogle(schema);

  const responseStream = await ai.models.generateContentStream({
    model,
    contents: inputJson,
    config: {
      systemInstruction: instructions,
      responseMimeType: 'application/json',
      responseJsonSchema: adaptedSchema,
      maxOutputTokens,
    },
  });

  let bufferText = '';
  let lastFinishReason: string | undefined;
  let lastUsage: {
    promptTokenCount?: number;
    candidatesTokenCount?: number;
    totalTokenCount?: number;
  } | undefined;
  let responseId: string | null = null;

  for await (const chunk of responseStream) {
    if (!responseId && typeof chunk.responseId === 'string') {
      responseId = chunk.responseId;
    }
    const delta = chunk.text ?? '';
    if (delta) {
      bufferText += delta;
      onDelta(delta);
    }
    const candidate = chunk.candidates?.[0];
    if (candidate?.finishReason) {
      lastFinishReason = String(candidate.finishReason);
    }
    if (chunk.usageMetadata) {
      lastUsage = chunk.usageMetadata;
    }
  }

  if (
    lastFinishReason &&
    lastFinishReason !== 'STOP' &&
    lastFinishReason !== 'FINISH_REASON_UNSPECIFIED'
  ) {
    if (lastFinishReason === 'MAX_TOKENS') {
      throw new Error(
        `La respuesta de Gemini alcanzó el límite máximo de tokens (${maxOutputTokens}).`
      );
    }
    throw new Error(`Generación interrumpida por Gemini (motivo: ${lastFinishReason}).`);
  }

  const text = extractJsonText(bufferText);
  if (!text) {
    throw new Error('No se recibió texto estructurado desde Google Gemini.');
  }

  const inTok = typeof lastUsage?.promptTokenCount === 'number' ? lastUsage.promptTokenCount : null;
  const outTok =
    typeof lastUsage?.candidatesTokenCount === 'number' ? lastUsage.candidatesTokenCount : null;
  const totalTok =
    typeof lastUsage?.totalTokenCount === 'number'
      ? lastUsage.totalTokenCount
      : inTok !== null && outTok !== null
        ? inTok + outTok
        : null;

  return {
    text,
    responseId,
    usage: lastUsage
      ? {
          input_tokens: inTok,
          output_tokens: outTok,
          total_tokens: totalTok,
        }
      : null,
  };
}

function rankModelId(provider: AIProviderId, id: string): number {
  const lower = id.toLowerCase();
  if (provider === 'openai') {
    if (lower === 'gpt-6.3-astra') return 1;
    if (lower === 'gpt-6.2-sol') return 2;
    if (lower === 'gpt-6.1-terra') return 3;
    if (lower === 'gpt-6-luna') return 4;
    if (lower.startsWith('gpt-6')) return 10;
    if (lower.startsWith('gpt-5.5') || lower.startsWith('gpt-5.4')) return 20;
    if (lower.startsWith('gpt-5')) return 30;
    if (lower.startsWith('o4') || lower.startsWith('o3') || lower.startsWith('o1')) return 40;
    return 50;
  }
  if (provider === 'anthropic') {
    if (lower.startsWith('claude-sonnet-5-6')) return 1;
    if (lower.startsWith('claude-opus-5-6')) return 2;
    if (lower.startsWith('claude-fable-5-2')) return 3;
    if (lower.startsWith('claude-haiku-5-5')) return 4;
    if (lower.includes('-5-')) return 10;
    return 30;
  }
  if (lower === 'gemini-helium') return 1;
  if (lower === 'gemini-4-neon') return 2;
  if (lower === 'gemini-4-carbon') return 3;
  if (lower === 'gemini-4-hydrogen') return 4;
  if (lower === 'gemini-3.5-flash-lite') return 5;
  if (lower.startsWith('gemini-4')) return 10;
  if (lower.startsWith('gemini-3')) return 20;
  return 40;
}

export async function testProviderConnection(params: {
  provider: AIProviderId;
  apiKey: string;
}): Promise<ProviderConnectionTestResult> {
  const { provider, apiKey } = params;

  if (provider === 'openai') {
    const client = new OpenAI({ apiKey, timeout: 20000, maxRetries: 0 });
    const excluded = /(realtime|audio|image|transcribe|tts|embedding|moderation|whisper|dall-e|sora|search|codex-mini-latest)/i;
    const allowed = /^(gpt-|o1|o3|o4)/i;
    const list: DetectedModelOption[] = [];
    for await (const m of client.models.list()) {
      if (allowed.test(m.id) && !excluded.test(m.id)) {
        list.push({ id: m.id });
      }
    }
    list.sort((a, b) => rankModelId('openai', a.id) - rankModelId('openai', b.id) || a.id.localeCompare(b.id));
    return {
      ok: true,
      provider,
      totalModels: list.length,
      models: list.slice(0, 60),
    };
  }

  if (provider === 'anthropic') {
    const client = new Anthropic({ apiKey, timeout: 20000, maxRetries: 0 });
    const list: DetectedModelOption[] = [];
    for await (const m of client.models.list({ limit: 100 })) {
      if (m.id.toLowerCase().startsWith('claude-')) {
        list.push({ id: m.id, label: m.display_name || undefined });
      }
    }
    list.sort((a, b) => rankModelId('anthropic', a.id) - rankModelId('anthropic', b.id) || a.id.localeCompare(b.id));
    return {
      ok: true,
      provider,
      totalModels: list.length,
      models: list.slice(0, 60),
    };
  }

  const ai = new GoogleGenAI({ apiKey });
  const pager = await ai.models.list({ config: { pageSize: 100 } });
  const excluded = /(embedding|imagen|veo|tts|transcribe|live|robotics|lyria|banana|audio|decision)/i;
  const list: DetectedModelOption[] = [];
  for await (const m of pager) {
    const rawId = (m.name ?? '').replace(/^models\//, '');
    if (!rawId.toLowerCase().startsWith('gemini-')) continue;
    if (excluded.test(rawId)) continue;
    if (Array.isArray(m.supportedActions) && m.supportedActions.length > 0 && !m.supportedActions.includes('generateContent')) {
      continue;
    }
    list.push({ id: rawId, label: m.displayName || undefined });
  }
  list.sort((a, b) => rankModelId('google', a.id) - rankModelId('google', b.id) || a.id.localeCompare(b.id));
  return {
    ok: true,
    provider,
    totalModels: list.length,
    models: list.slice(0, 60),
  };
}
