import { redirect } from 'next/navigation';
import AppShell from '@/components/AppShell';
import RoutesDashboard, {
  type BatchSummary,
  type RouteSummary,
} from '@/components/RoutesDashboard';
import { getAuthenticatedUser } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const { supabase, user } = await getAuthenticatedUser();
  if (!user) {
    redirect('/login');
  }

  const [{ data: routes }, { data: batches }] = await Promise.all([
    supabase
      .from('learning_routes')
      .select(
        'id, batch_id, id_ruta, asignatura, curso, titulo, estado, incluir_figuras, incluir_revision_docente, proveedor, modelo, version, minutos_totales, es_demo, validacion_avisos, error_detalle, objetivos_aprendizaje, created_at'
      )
      .order('created_at', { ascending: false }),
    supabase
      .from('route_batches')
      .select(
        'id, nombre, source_filename, total_rows, completed_rows, failed_rows, incluir_revision_docente, proveedor, modelo, estado, created_at'
      )
      .order('created_at', { ascending: false })
      .limit(20),
  ]);

  return (
    <AppShell userEmail={user.email ?? 'docente'}>
      <RoutesDashboard
        initialRoutes={(routes ?? []) as RouteSummary[]}
        initialBatches={(batches ?? []) as BatchSummary[]}
      />
    </AppShell>
  );
}
