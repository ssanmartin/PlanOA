import { metric } from '@vercel/functions';
import OpenAI from 'openai';
import { type NextRequest } from 'next/server';
import { getDefaultModel, isOpenAIConfigured, leerConfiguracion } from '@/lib/engine/config';
import { cargarFuentesDesdeSupabase, leerIndice, resolverObjetivos } from '@/lib/engine/curriculo';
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

  if (!isOpenAIConfigured()) {
    metric('planoa.route.generated', 1, { outcome: 'missing_api_key' });
    return Response.json(
      {
        error:
          'Falta OPENAI_API_KEY en el servidor. Configura la variable de entorno OPENAI_API_KEY en Vercel (Settings → Environment Variables) o en tu archivo .env.local para generar rutas con IA.',
      },
      { status: 503 }
    );
  }

  let body: {
    entrada?: Record<string, unknown>;
    incluir_revision_docente?: boolean;
    modelo?: string;
    batch_id?: string | null;
    route_id?: string | null;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return Response.json({ error: 'Cuerpo JSON inválido.' }, { status: 400 });
  }

  const config = leerConfiguracion();
  const incluirRevision =
    typeof body.incluir_revision_docente === 'boolean' ? body.incluir_revision_docente : true;
  const modelo = body.modelo?.trim() || getDefaultModel();

  let filaResuelta;
  let schema: Record<string, unknown>;
  let instrucciones: string;
  let inputJson: string;
  let metadatos;
  let origenes;
  let objetivos;

  try {
    const filaValidada = validarFilaEntrada(body.entrada ?? {});
    const indice = leerIndice();
    filaResuelta = resolverObjetivos(filaValidada, indice);
    const fuentes = await cargarFuentesDesdeSupabase(
      supabase,
      filaResuelta,
      indice,
      config.curriculo.max_caracteres_total
    );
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
    metric('planoa.route.generated', 1, { outcome: 'validation_error' });
    return Response.json({ error: (err as Error).message }, { status: 400 });
  }

  const solicitud = {
    model: modelo,
    instructions: instrucciones,
    input: inputJson,
    text: {
      format: {
        type: 'json_schema',
        name: 'ruta_de_aprendizaje',
        strict: true,
        schema,
      },
    },
    max_output_tokens: config.max_output_tokens,
    stream: true,
  };

  let routeRowId = body.route_id ?? null;
  if (routeRowId) {
    await supabase
      .from('learning_routes')
      .update({
        estado: 'generando',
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
                chars: charsReceived,
                estimatedTokens: Math.ceil(charsReceived / 4),
                elapsedMs: Math.round(performance.now() - startedAt),
              })
            );
          } catch {
            // Stream may already be closed
          }
        }, 4000);

        const client = new OpenAI({
          apiKey: process.env.OPENAI_API_KEY,
          timeout: config.timeout_segundos * 1000,
          maxRetries: 0,
        });

        const responseStream = client.responses.stream({
          model: modelo,
          instructions: instrucciones,
          input: inputJson,
          text: {
            format: {
              type: 'json_schema',
              name: 'ruta_de_aprendizaje',
              strict: true,
              schema,
            },
          },
          max_output_tokens: config.max_output_tokens,
        });

        let bufferText = '';
        for await (const event of responseStream) {
          if (event.type === 'response.output_text.delta') {
            const delta = (event as { delta?: string }).delta ?? '';
            bufferText += delta;
            charsReceived += delta.length;
            const now = Date.now();
            if (now - lastPing >= 600) {
              lastPing = now;
              controller.enqueue(
                sseEvent('progress', {
                  phase: 'generando',
                  chars: charsReceived,
                  estimatedTokens: Math.ceil(charsReceived / 4),
                  elapsedMs: Math.round(performance.now() - startedAt),
                })
              );
            }
          }
        }

        if (heartbeat) {
          clearInterval(heartbeat);
          heartbeat = null;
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

        const outputText = finalResponse.output_text || bufferText;
        if (!outputText) {
          throw new Error('No se recibió texto estructurado desde OpenAI.');
        }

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
          modelo,
          fuentes_curriculares: metadatos,
          response_id: finalResponse.id ?? null,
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
          uso_api: finalResponse.usage ?? null,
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

        metric('planoa.route.generated', 1, { outcome: 'success', model: modelo });
        metric('planoa.route.generation_duration_ms', durationMs, { outcome: 'success', model: modelo });

        controller.enqueue(
          sseEvent('completed', {
            routeId: routeRowId,
            titulo: contenido.definiciones.titulo,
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
        const message = (err as Error).message || 'Error inesperado durante la generación.';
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

        metric('planoa.route.generated', 1, { outcome: 'error', model: modelo });
        metric('planoa.route.generation_duration_ms', durationMs, { outcome: 'error', model: modelo });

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
