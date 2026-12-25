import { NextResponse } from 'next/server';
import { crearPaqueteDemo } from '@/lib/engine/demo';
import { cargarSchema } from '@/lib/engine/prompts';
import { validarContenido } from '@/lib/engine/validacion';
import { getAuthenticatedUser } from '@/lib/supabase/server';

export async function POST() {
  const { supabase, user } = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json({ error: 'Debes iniciar sesión.' }, { status: 401 });
  }

  const suffix = Math.random().toString(36).slice(2, 6).toUpperCase();
  const paquete = crearPaqueteDemo(`DEMO-1M-OA03-${suffix}`);
  const schema = cargarSchema({ incluirRevisionDocente: true, incluirFiguras: true });
  const valRes = validarContenido(paquete.contenido, schema, paquete.entrada);

  const { data, error } = await supabase
    .from('learning_routes')
    .insert({
      user_id: user.id,
      id_ruta: paquete.entrada.id_ruta,
      asignatura: paquete.entrada.asignatura,
      curso: paquete.entrada.curso,
      titulo: paquete.contenido.definiciones.titulo,
      estado: 'completado',
      incluir_figuras: true,
      incluir_revision_docente: true,
      modelo: 'sin_api',
      version: paquete.version,
      entrada: paquete.entrada,
      entrada_original: paquete.entrada,
      objetivos_aprendizaje: paquete.objetivos_aprendizaje,
      origen_definiciones: paquete.origen_definiciones,
      fuentes_curriculares: [],
      contenido: paquete.contenido,
      paquete_completo: paquete,
      generacion: paquete.generacion,
      metricas: {
        figuras_por_etapa: valRes.figurasPorEtapa,
        ejercicios_por_oa: valRes.ejerciciosPorOa,
        uso_api: null,
      },
      validacion_avisos: valRes.avisos,
      minutos_totales: valRes.minutosTotales,
      es_demo: true,
    })
    .select('id, id_ruta, titulo')
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true, route: data });
}
