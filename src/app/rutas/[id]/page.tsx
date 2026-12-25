import { notFound, redirect } from 'next/navigation';
import AppShell from '@/components/AppShell';
import RouteViewer from '@/components/RouteViewer';
import type { LearningRouteRow } from '@/lib/engine/types';
import { getAuthenticatedUser } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export default async function RouteDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { supabase, user } = await getAuthenticatedUser();
  if (!user) {
    redirect('/login');
  }

  const { data, error } = await supabase
    .from('learning_routes')
    .select('*')
    .eq('id', id)
    .single();

  if (error || !data) {
    notFound();
  }

  return (
    <AppShell userEmail={user.email ?? 'docente'}>
      <RouteViewer route={data as LearningRouteRow} />
    </AppShell>
  );
}
