import { metric } from '@vercel/functions';
import { NextResponse, type NextRequest } from 'next/server';
import { getServerDefaultModel, isValidProvider } from '@/lib/ai/catalog';
import { getUserAISettingsSummary } from '@/lib/ai/settings';
import { leerConfiguracion } from '@/lib/engine/config';
import { cargarFuentesDesdeSupabase } from '@/lib/engine/curriculo';
import { leerEntradaBuffer } from '@/lib/engine/entrada';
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
    const formData = await request.formData();
    const file = formData.get('file');
    if (!(file instanceof File)) {
      return NextResponse.json({ error: 'Debes adjuntar un archivo .csv o .xlsx.' }, { status: 400 });
    }
    const hoja = String(formData.get('hoja') || 'Rutas').trim() || 'Rutas';
    const guardar = String(formData.get('guardar') || 'false') === 'true';
    const incluirRevision = String(formData.get('incluir_revision_docente') || 'true') !== 'false';
    const requestedProvider = String(formData.get('proveedor') || '').trim();
    const requestedModel = String(formData.get('modelo') || '').trim();
    const nombre = String(formData.get('nombre') || '').trim() || file.name;

    const userSettings = await getUserAISettingsSummary(supabase, user.id);
    const proveedor = isValidProvider(requestedProvider)
      ? requestedProvider
      : userSettings.defaultProvider;
    const modelo =
      requestedModel ||
      (proveedor === userSettings.defaultProvider
        ? userSettings.defaultModel
        : getServerDefaultModel(proveedor));

    const buffer = Buffer.from(await file.arrayBuffer());
    const filas = await leerEntradaBuffer(buffer, file.name, hoja);
    const config = leerConfiguracion();

    const preview = [];
    const preparedItems = [];
    for (const fila of filas) {
      const { filaResuelta: resuelta, fuentes } = await cargarFuentesDesdeSupabase(
        supabase,
        fila,
        { maxCaracteresTotal: config.curriculo.max_caracteres_total }
      );
      const objetivos = extraerObjetivos(resuelta);
      const origenes = origenDefiniciones(resuelta);
      const { instrucciones, entrada: inputJson, metadatos } = construirSolicitud(resuelta, fuentes);
      preview.push({
        id_ruta: resuelta.id_ruta,
        asignatura: resuelta.asignatura,
        curso: resuelta.curso,
        objetivos,
        incluir_figuras: Boolean(resuelta.incluir_figuras),
        horas_pedagogicas: resuelta.horas_pedagogicas,
        ejercicios_por_oa: resuelta.ejercicios_por_oa,
        fuentes: metadatos.map((m) => m.id),
        caracteres_contexto: fuentes.reduce((acc, f) => acc + f.texto.length, 0),
        entrada: resuelta,
      });
      preparedItems.push({ fila, resuelta, objetivos, origenes, metadatos, instrucciones, inputJson });
    }

    if (!guardar) {
      metric('planoa.batch.imported', 1, { outcome: 'validated', provider: proveedor });
      return NextResponse.json({ ok: true, saved: false, count: preview.length, rows: preview });
    }

    const { data: batch, error: batchError } = await supabase
      .from('route_batches')
      .insert({
        user_id: user.id,
        nombre,
        source_filename: file.name,
        total_rows: preparedItems.length,
        completed_rows: 0,
        failed_rows: 0,
        incluir_revision_docente: incluirRevision,
        proveedor,
        modelo,
        estado: 'preparado',
        resumen: preview.map((r) => ({ id_ruta: r.id_ruta, estado: 'preparado' })),
      })
      .select('id, nombre, total_rows, estado, proveedor, modelo, created_at')
      .single();

    if (batchError) {
      return NextResponse.json({ error: batchError.message }, { status: 500 });
    }

    const schemaCache = new Map<boolean, Record<string, unknown>>();
    const rowsToInsert = preparedItems.map((item) => {
      const fig = Boolean(item.resuelta.incluir_figuras);
      let schema = schemaCache.get(fig);
      if (!schema) {
        schema = cargarSchema({ incluirRevisionDocente: incluirRevision, incluirFiguras: fig });
        schemaCache.set(fig, schema);
      }
      const solicitud = {
        provider: proveedor,
        model: modelo,
        instructions: item.instrucciones,
        input: item.inputJson,
        schema,
        max_output_tokens: config.max_output_tokens,
        stream: true,
      };

      return {
        user_id: user.id,
        batch_id: batch.id,
        id_ruta: item.resuelta.id_ruta,
        asignatura: item.resuelta.asignatura,
        curso: item.resuelta.curso,
        titulo: null,
        estado: 'preparado',
        incluir_figuras: fig,
        incluir_revision_docente: incluirRevision,
        proveedor,
        modelo,
        version: config.version,
        entrada: item.resuelta,
        entrada_original: item.fila,
        objetivos_aprendizaje: item.objetivos,
        origen_definiciones: item.origenes,
        fuentes_curriculares: item.metadatos,
        solicitud,
      };
    });

    const { data: savedRoutes, error: insertError } = await supabase
      .from('learning_routes')
      .insert(rowsToInsert)
      .select('id, id_ruta, asignatura, curso, estado, incluir_figuras');

    if (insertError) {
      return NextResponse.json({ error: insertError.message }, { status: 500 });
    }

    metric('planoa.batch.imported', 1, { outcome: 'saved', provider: proveedor });
    return NextResponse.json({
      ok: true,
      saved: true,
      batch,
      routes: savedRoutes,
      rows: preview,
    });
  } catch (err) {
    metric('planoa.batch.imported', 1, { outcome: 'error' });
    return NextResponse.json(
      { ok: false, error: (err as Error).message || 'No se pudo procesar el archivo.' },
      { status: 400 }
    );
  }
}
