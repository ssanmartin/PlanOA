import { NextResponse } from 'next/server';
import { getAuthenticatedUser } from '@/lib/supabase/server';

export async function GET() {
  const { supabase, user } = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json({ error: 'Debes iniciar sesión.' }, { status: 401 });
  }

  const { data: routes, error: routesError } = await supabase
    .from('learning_routes')
    .select(
      'id, batch_id, id_ruta, asignatura, curso, titulo, estado, incluir_figuras, incluir_revision_docente, modelo, version, minutos_totales, es_demo, validacion_avisos, error_detalle, objetivos_aprendizaje, created_at, updated_at'
    )
    .order('created_at', { ascending: false });

  if (routesError) {
    return NextResponse.json({ error: routesError.message }, { status: 500 });
  }

  const { data: batches, error: batchesError } = await supabase
    .from('route_batches')
    .select('id, nombre, source_filename, total_rows, completed_rows, failed_rows, incluir_revision_docente, modelo, estado, created_at')
    .order('created_at', { ascending: false })
    .limit(20);

  if (batchesError) {
    return NextResponse.json({ error: batchesError.message }, { status: 500 });
  }

  return NextResponse.json({
    routes: routes ?? [],
    batches: batches ?? [],
  });
}
