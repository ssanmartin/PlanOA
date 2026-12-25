import { metric } from '@vercel/functions';
import { type NextRequest } from 'next/server';
import { getProviderInfo, isValidProvider } from '@/lib/ai/catalog';
import { formatProviderError, generateStructuredRoute } from '@/lib/ai/providers';
import { resolveProviderCredentials } from '@/lib/ai/settings';
import { leerConfiguracion } from '@/lib/engine/config';
import { cargarFuentesDesdeSupabase } from '@/lib/engine/curriculo';
import { validarFilaEntrada } from '@/lib/engine/entrada';
import { extraerObjetivos } from '@/lib/engine/objetivos';
import { cargarSchema, construirSolicitud } from '@/lib/engine/prompts';
import type { ContenidoRuta, PaqueteRuta } from '@/lib/engine/types';
import { origenDefiniciones, validarContenido } from '@/lib/engine/validacion';
import { getAuthenticatedUser } from '@/lib/supabase/server';

export const maxDuration = 300;

function sseEvent(event: string, data: unknown): Uint8Array {
  const encoder = new TextEncoder();
  return encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}

export async function POST(request: NextRequest) {
  const { supabase, user } = await getAuthenticatedUser();
  if (!user) {
    return Response.json({ error: 'Debes iniciar sesión.' }, { status: 401 });
  }

  let body: {
    entrada?: Record<string, unknown>;
    incluir_revision_docente?: boolean;
    proveedor?: string;
    modelo?: string;
    batch_id?: string | null;
    route_id?: string | null;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return Response.json({ error: 'Cuerpo JSON inválido.' }, { status: 400 });
  }

  if (body.proveedor !== undefined && body.proveedor !== '' && !isValidProvider(body.proveedor)) {
    return Response.json(
      { error: 'Proveedor de IA inválido. Usa openai, anthropic o google.' },
      { status: 400 }
    );
  }

  let credentials;
  try {
    credentials = await resolveProviderCredentials(
      supabase,
      user.id,
      body.proveedor || null,
      body.modelo || null
    );
  } catch (err) {
    return Response.json(
      { error: (err as Error).message || 'No se pudieron resolver las credenciales de IA.' },
      { status: 500 }
    );
  }

  const { provider, model: modelo, apiKey } = credentials;
  const providerInfo = getProviderInfo(provider);

  if (!apiKey) {
    metric('planoa.route.generated', 1, { outcome: 'missing_api_key', provider, model: modelo });
    return Response.json(
      {
        error: `No hay clave API configurada para ${providerInfo.name}. Ingresa tu clave secreta en Configuración (/configuracion) o define ${providerInfo.envVarNames[0]} en el servidor.`,
      },
      { status: 503 }
    );
  }

  const config = leerConfiguracion();
  const incluirRevision =
    typeof body.incluir_revision_docente === 'boolean' ? body.incluir_revision_docente : true;

  let filaResuelta;
  let schema: Record<string, unknown>;
  let instrucciones: string;
  let inputJson: string;
  let metadatos;
  let origenes;
  let objetivos;

  try {
    const filaValidada = validarFilaEntrada(body.entrada ?? {});
    const loaded = await cargarFuentesDesdeSupabase(supabase, filaValidada, {
      maxCaracteresTotal: config.curriculo.max_caracteres_total,
    });
    filaResuelta = loaded.filaResuelta;
    const fuentes = loaded.fuentes;
    schema = cargarSchema({
      incluirRevisionDocente: incluirRevision,
      incluirFiguras: Boolean(filaResuelta.incluir_figuras),
    });
    const built = construirSolicitud(filaResuelta, fuentes);
    instrucciones = built.instrucciones;
    inputJson = built.entrada;
    metadatos = built.metadatos;
    origenes = origenDefiniciones(filaResuelta);
    objetivos = extraerObjetivos(filaResuelta);
  } catch (err) {
    metric('planoa.route.generated', 1, { outcome: 'validation_error', provider, model: modelo });
    return Response.json({ error: (err as Error).message }, { status: 400 });
  }

  // Never store API keys in solicitud
  const solicitud = {
    provider,
    model: modelo,
    instructions: instrucciones,
    input: inputJson,
    schema,
    max_output_tokens: config.max_output_tokens,
    stream: true,
  };

  let routeRowId = body.route_id ?? null;
  if (routeRowId) {
    await supabase
      .from('learning_routes')
      .update({
        estado: 'generando',
        proveedor: provider,
        modelo,
        incluir_figuras: Boolean(filaResuelta.incluir_figuras),
        incluir_revision_docente: incluirRevision,
        entrada: filaResuelta,
        entrada_original: body.entrada ?? null,
        objetivos_aprendizaje: objetivos,
        origen_definiciones: origenes,
        fuentes_curriculares: metadatos,
        solicitud,
        error_detalle: null,
      })
      .eq('id', routeRowId);
  } else {
    const { data: inserted, error: insertError } = await supabase
      .from('learning_routes')
      .insert({
        user_id: user.id,
        batch_id: body.batch_id ?? null,
        id_ruta: filaResuelta.id_ruta,
        asignatura: filaResuelta.asignatura,
        curso: filaResuelta.curso,
        titulo: null,
        estado: 'generando',
        incluir_figuras: Boolean(filaResuelta.incluir_figuras),
        incluir_revision_docente: incluirRevision,
        proveedor: provider,
        modelo,
        version: config.version,
        entrada: filaResuelta,
        entrada_original: body.entrada ?? null,
        objetivos_aprendizaje: objetivos,
        origen_definiciones: origenes,
        fuentes_curriculares: metadatos,
        solicitud,
      })
      .select('id')
      .single();

    if (insertError) {
      return Response.json({ error: insertError.message }, { status: 500 });
    }
    routeRowId = inserted.id as string;
  }

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const startedAt = performance.now();
      let charsReceived = 0;
      let lastPing = Date.now();
      let heartbeat: ReturnType<typeof setInterval> | null = null;

      try {
        controller.enqueue(
          sseEvent('started', {
            routeId: routeRowId,
            idRuta: filaResuelta.id_ruta,
            proveedor: provider,
            modelo,
            incluirFiguras: filaResuelta.incluir_figuras,
            incluirRevisionDocente: incluirRevision,
          })
        );

        heartbeat = setInterval(() => {
          try {
            controller.enqueue(
              sseEvent('progress', {
                phase: 'generando',
                proveedor: provider,
                modelo,
                chars: charsReceived,
                estimatedTokens: Math.ceil(charsReceived / 4),
                elapsedMs: Math.round(performance.now() - startedAt),
              })
            );
          } catch {
            // Stream may already be closed
          }
        }, 4000);

        const result = await generateStructuredRoute({
          provider,
          apiKey,
          model: modelo,
          instructions: instrucciones,
          inputJson,
          schema,
          maxOutputTokens: config.max_output_tokens,
          timeoutSeconds: config.timeout_segundos,
          onDelta(delta) {
            charsReceived += delta.length;
            const now = Date.now();
            if (now - lastPing >= 600) {
              lastPing = now;
              try {
                controller.enqueue(
                  sseEvent('progress', {
                    phase: 'generando',
                    proveedor: provider,
                    modelo,
                    chars: charsReceived,
                    estimatedTokens: Math.ceil(charsReceived / 4),
                    elapsedMs: Math.round(performance.now() - startedAt),
                  })
                );
              } catch {
                // Ignore closed stream writes
              }
            }
          },
        });

        if (heartbeat) {
          clearInterval(heartbeat);
          heartbeat = null;
        }

        const outputText = result.text;

        controller.enqueue(
          sseEvent('validating', {
            chars: outputText.length,
            elapsedMs: Math.round(performance.now() - startedAt),
          })
        );

        const contenido = JSON.parse(outputText) as ContenidoRuta;
        const valRes = validarContenido(contenido, schema, filaResuelta);
        const fechaIso = new Date().toISOString();

        const generacion = {
          fecha: fechaIso,
          proveedor: provider,
          modelo,
          fuentes_curriculares: metadatos,
          response_id: result.responseId,
          minutos_totales: valRes.minutosTotales,
          incluir_revision_docente: incluirRevision,
          incluir_figuras: Boolean(filaResuelta.incluir_figuras),
        };

        const paqueteCompleto: PaqueteRuta = {
          version: config.version,
          entrada: filaResuelta,
          objetivos_aprendizaje: objetivos,
          origen_definiciones: origenes,
          generacion,
          contenido,
        };

        const durationMs = Math.round(performance.now() - startedAt);
        const metricas = {
          duracion_ms: durationMs,
          caracteres_salida: outputText.length,
          tokens_estimados_salida: Math.ceil(outputText.length / 4),
          uso_api: result.usage,
          figuras_por_etapa: valRes.figurasPorEtapa,
          ejercicios_por_oa: valRes.ejerciciosPorOa,
        };

        await supabase
          .from('learning_routes')
          .update({
            titulo: contenido.definiciones.titulo,
            estado: 'completado',
            contenido,
            paquete_completo: paqueteCompleto,
            generacion,
            metricas,
            validacion_avisos: valRes.avisos,
            minutos_totales: valRes.minutosTotales,
            error_detalle: null,
          })
          .eq('id', routeRowId);

        if (body.batch_id) {
          const { data: siblings } = await supabase
            .from('learning_routes')
            .select('id_ruta, estado')
            .eq('batch_id', body.batch_id);
          if (siblings) {
            const completedCount = siblings.filter((s) => s.estado === 'completado').length;
            const failedCount = siblings.filter((s) => s.estado === 'error').length;
            const pendingCount = siblings.length - completedCount - failedCount;
            const batchState =
              pendingCount > 0
                ? 'procesando'
                : failedCount === 0
                  ? 'completado'
                  : completedCount > 0
                    ? 'completado_con_errores'
                    : 'error';
            await supabase
              .from('route_batches')
              .update({
                completed_rows: completedCount,
                failed_rows: failedCount,
                estado: batchState,
                resumen: siblings,
              })
              .eq('id', body.batch_id);
          }
        }

        metric('planoa.route.generated', 1, { outcome: 'success', provider, model: modelo });
        metric('planoa.route.generation_duration_ms', durationMs, {
          outcome: 'success',
          provider,
          model: modelo,
        });

        controller.enqueue(
          sseEvent('completed', {
            routeId: routeRowId,
            titulo: contenido.definiciones.titulo,
            proveedor: provider,
            modelo,
            minutosTotales: valRes.minutosTotales,
            avisos: valRes.avisos,
            metricas,
          })
        );
      } catch (err) {
        if (heartbeat) {
          clearInterval(heartbeat);
          heartbeat = null;
        }
        const message = formatProviderError(provider, err);
        const durationMs = Math.round(performance.now() - startedAt);

        await supabase
          .from('learning_routes')
          .update({
            estado: 'error',
            error_detalle: message,
            metricas: { duracion_ms: durationMs, caracteres_salida: charsReceived },
          })
          .eq('id', routeRowId);

        if (body.batch_id) {
          const { data: siblings } = await supabase
            .from('learning_routes')
            .select('id_ruta, estado')
            .eq('batch_id', body.batch_id);
          if (siblings) {
            const completedCount = siblings.filter((s) => s.estado === 'completado').length;
            const failedCount = siblings.filter((s) => s.estado === 'error').length;
            const pendingCount = siblings.length - completedCount - failedCount;
            const batchState =
              pendingCount > 0
                ? 'procesando'
                : failedCount === 0
                  ? 'completado'
                  : completedCount > 0
                    ? 'completado_con_errores'
                    : 'error';
            await supabase
              .from('route_batches')
              .update({
                completed_rows: completedCount,
                failed_rows: failedCount,
                estado: batchState,
                resumen: siblings,
              })
              .eq('id', body.batch_id);
          }
        }

        metric('planoa.route.generated', 1, { outcome: 'error', provider, model: modelo });
        metric('planoa.route.generation_duration_ms', durationMs, {
          outcome: 'error',
          provider,
          model: modelo,
        });

        controller.enqueue(sseEvent('error', { routeId: routeRowId, error: message }));
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
    },
  });
}
