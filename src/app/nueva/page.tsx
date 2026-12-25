import { redirect } from 'next/navigation';
import AppShell from '@/components/AppShell';
import NewRouteStudio, { type CourseItem, type ObjectiveItem } from '@/components/NewRouteStudio';
import { getDefaultModel, isOpenAIConfigured } from '@/lib/engine/config';
import { getAuthenticatedUser } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export default async function NuevaRutaPage() {
  const { supabase, user } = await getAuthenticatedUser();
  if (!user) {
    redirect('/login');
  }

  const [{ data: courses }, { data: objectives }] = await Promise.all([
    supabase
      .from('curriculum_courses')
      .select('id, asignatura, curso, prefijo, unidades')
      .order('asignatura', { ascending: true })
      .order('curso', { ascending: true }),
    supabase
      .from('curriculum_objectives')
      .select('id, course_id, oa_number, oa_code, texto, unidades, paginas_bases')
      .order('course_id', { ascending: true })
      .order('oa_number', { ascending: true }),
  ]);

  return (
    <AppShell userEmail={user.email ?? 'docente'}>
      <NewRouteStudio
        courses={(courses ?? []) as CourseItem[]}
        objectives={(objectives ?? []) as ObjectiveItem[]}
        openaiConfigured={isOpenAIConfigured()}
        defaultModel={getDefaultModel()}
      />
    </AppShell>
  );
}
