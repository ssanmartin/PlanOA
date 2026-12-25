import { metric } from '@vercel/functions';
import { NextResponse, type NextRequest } from 'next/server';
import type { PaqueteRuta } from '@/lib/engine/types';
import { generarWordDocente, generarWordEstudiante, nombreArchivo } from '@/lib/engine/word/export';
import { getAuthenticatedUser } from '@/lib/supabase/server';

type RouteContext = { params: Promise<{ id: string }> };

function asciiFallback(filename: string): string {
  return filename
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\x20-\x7e]/g, '_');
}

export async function GET(request: NextRequest, context: RouteContext) {
  const startedAt = performance.now();
  const { id } = await context.params;
  const tipo = new URL(request.url).searchParams.get('tipo') === 'docente' ? 'docente' : 'estudiante';

  const { supabase, user } = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json({ error: 'Debes iniciar sesión.' }, { status: 401 });
  }

  const { data, error } = await supabase
    .from('learning_routes')
    .select('paquete_completo, contenido, entrada, objetivos_aprendizaje, origen_definiciones, generacion, version')
    .eq('id', id)
    .single();

  if (error || !data) {
    return NextResponse.json({ error: 'Ruta no encontrada.' }, { status: 404 });
  }

  const paquete: PaqueteRuta | null =
    (data.paquete_completo as PaqueteRuta | null) ??
    (data.contenido
      ? {
          version: data.version as string,
          entrada: data.entrada,
          objetivos_aprendizaje: data.objetivos_aprendizaje ?? [],
          origen_definiciones: data.origen_definiciones,
          generacion: data.generacion,
          contenido: data.contenido,
        }
      : null);

  if (!paquete) {
    return NextResponse.json({ error: 'Esta ruta aún no tiene contenido generado.' }, { status: 400 });
  }

  try {
    const buffer =
      tipo === 'docente'
        ? await generarWordDocente(paquete)
        : await generarWordEstudiante(paquete);

    const baseName = nombreArchivo(paquete);
    const filename = tipo === 'docente' ? `${baseName}_docente.docx` : `${baseName}.docx`;
    const durationMs = Math.round(performance.now() - startedAt);

    metric('planoa.word.exported', 1, { outcome: 'success', tipo });
    metric('planoa.word.export_duration_ms', durationMs, { outcome: 'success', tipo });

    return new Response(new Uint8Array(buffer), {
      headers: {
        'Content-Type':
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'Content-Disposition': `attachment; filename="${asciiFallback(filename)}"; filename*=UTF-8''${encodeURIComponent(filename)}`,
        'Cache-Control': 'no-store',
      },
    });
  } catch (err) {
    metric('planoa.word.exported', 1, { outcome: 'error', tipo });
    return NextResponse.json(
      { error: (err as Error).message || 'Error al generar el documento Word.' },
      { status: 400 }
    );
  }
}
