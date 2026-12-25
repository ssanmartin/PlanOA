import { NextResponse, type NextRequest } from 'next/server';
import { getAuthenticatedUser } from '@/lib/supabase/server';

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(request: NextRequest, context: RouteContext) {
  const { id } = await context.params;
  const tipo = new URL(request.url).searchParams.get('tipo') === 'solicitud' ? 'solicitud' : 'paquete';

  const { supabase, user } = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json({ error: 'Debes iniciar sesión.' }, { status: 401 });
  }

  const { data, error } = await supabase
    .from('learning_routes')
    .select('id_ruta, paquete_completo, solicitud')
    .eq('id', id)
    .single();

  if (error || !data) {
    return NextResponse.json({ error: 'Ruta no encontrada.' }, { status: 404 });
  }

  const payload = tipo === 'solicitud' ? data.solicitud : data.paquete_completo;
  if (!payload) {
    return NextResponse.json(
      { error: tipo === 'solicitud' ? 'No hay solicitud guardada para esta ruta.' : 'No hay JSON completo para esta ruta.' },
      { status: 404 }
    );
  }

  const slug = String(data.id_ruta || 'ruta').replace(/[^A-Za-z0-9_-]/g, '_');
  const filename = tipo === 'solicitud' ? `${slug}_solicitud.json` : `${slug}_ruta_generada.json`;

  return new Response(JSON.stringify(payload, null, 2), {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Cache-Control': 'no-store',
    },
  });
}
