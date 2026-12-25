import { metric } from '@vercel/functions';
import { NextResponse, type NextRequest } from 'next/server';
import { getServerDefaultModel, isValidProvider } from '@/lib/ai/catalog';
import { getUserAISettingsSummary } from '@/lib/ai/settings';
import { leerConfiguracion } from '@/lib/engine/config';
import { cargarFuentesDesdeSupabase } from '@/lib/engine/curriculo';
import { validarFilaEntrada } from '@/lib/engine/entrada';
import { extraerObjetivos } from '@/lib/engine/objetivos';
import { cargarSchema, construirSolicitud } from '@/lib/engine/prompts';
import { origenDefiniciones } from '@/lib/engine/validacion';
import { getAuthenticatedUser } from '@/lib/supabase/server';

export async function POST(request: NextRequest) {
  const { supabase, user } = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json({ error: 'Debes iniciar sesión.' }, { status: 401 });
  }

  try {
    const body = (await request.json()) as {
      entrada: Record<string, unknown>;
      incluir_revision_docente?: boolean;
      proveedor?: string;
      modelo?: string;
      mode?: 'validar' | 'preparar';
      guardar?: boolean;
      batch_id?: string | null;
    };

    const mode = body.mode === 'preparar' ? 'preparar' : 'validar';
    const incluirRevision =
      typeof body.incluir_revision_docente === 'boolean' ? body.incluir_revision_docente : true;
    const config = leerConfiguracion();
    const userSettings = await getUserAISettingsSummary(supabase, user.id);

    const proveedor = isValidProvider(body.proveedor)
      ? body.proveedor
      : userSettings.defaultProvider;
    const modelo =
      body.modelo?.trim() ||
      (proveedor === userSettings.defaultProvider
        ? userSettings.defaultModel
        : getServerDefaultModel(proveedor));

    const filaValidada = validarFilaEntrada(body.entrada ?? {});
    const { filaResuelta, fuentes } = await cargarFuentesDesdeSupabase(supabase, filaValidada, {
      maxCaracteresTotal: config.curriculo.max_caracteres_total,
    });
    const schema = cargarSchema({
      incluirRevisionDocente: incluirRevision,
      incluirFiguras: Boolean(filaResuelta.incluir_figuras),
    });
    const { instrucciones, entrada: inputJson, metadatos } = construirSolicitud(filaResuelta, fuentes);
    const origenes = origenDefiniciones(filaResuelta);
    const objetivos = extraerObjetivos(filaResuelta);

    const solicitud = {
      provider: proveedor,
      model: modelo,
      instructions: instrucciones,
      input: inputJson,
      schema,
      max_output_tokens: config.max_output_tokens,
      stream: true,
    };

    let savedId: string | null = null;
    if (body.guardar) {
      const { data, error } = await supabase
        .from('learning_routes')
        .insert({
          user_id: user.id,
          batch_id: body.batch_id ?? null,
          id_ruta: filaResuelta.id_ruta,
          asignatura: filaResuelta.asignatura,
          curso: filaResuelta.curso,
          titulo: null,
          estado: mode === 'preparar' ? 'preparado' : 'validado',
          incluir_figuras: Boolean(filaResuelta.incluir_figuras),
          incluir_revision_docente: incluirRevision,
          proveedor,
          modelo,
          version: config.version,
          entrada: filaResuelta,
          entrada_original: body.entrada,
          objetivos_aprendizaje: objetivos,
          origen_definiciones: origenes,
          fuentes_curriculares: metadatos,
          solicitud,
        })
        .select('id')
        .single();

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }
      savedId = data.id as string;
    }

    const propuestos = Object.entries(origenes)
      .filter(([, v]) => v === 'propuesto_por_modelo')
      .map(([k]) => k);

    metric(mode === 'preparar' ? 'planoa.route.prepared' : 'planoa.route.validated', 1, {
      outcome: 'success',
      provider: proveedor,
    });

    return NextResponse.json({
      ok: true,
      mode,
      savedId,
      proveedor,
      modelo,
      entrada: filaResuelta,
      objetivos_aprendizaje: objetivos,
      origen_definiciones: origenes,
      campos_por_proponer: propuestos,
      fuentes_curriculares: metadatos,
      caracteres_contexto: fuentes.reduce((acc, f) => acc + f.texto.length, 0),
    });
  } catch (err) {
    metric('planoa.route.validated', 1, { outcome: 'error' });
    return NextResponse.json(
      { ok: false, error: (err as Error).message || 'Error de validación.' },
      { status: 400 }
    );
  }
}
