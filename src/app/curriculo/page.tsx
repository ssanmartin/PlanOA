import { redirect } from 'next/navigation';
import AppShell from '@/components/AppShell';
import CurriculumExplorer, {
  type ExplorerCourse,
  type ExplorerDoc,
  type ExplorerObjective,
} from '@/components/CurriculumExplorer';
import { getAuthenticatedUser } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export default async function CurriculoPage() {
  const { supabase, user } = await getAuthenticatedUser();
  if (!user) {
    redirect('/login');
  }

  const [{ data: courses }, { data: documents }, { data: objectives }] = await Promise.all([
    supabase
      .from('curriculum_courses')
      .select('id, asignatura, curso, prefijo, programa_id, base_id, unidades')
      .order('asignatura', { ascending: true })
      .order('curso', { ascending: true }),
    supabase
      .from('curriculum_documents')
      .select('id, titulo, url, edicion, sha256_pdf, observaciones, fecha_repositorio')
      .order('id', { ascending: true }),
    supabase
      .from('curriculum_objectives')
      .select('id, course_id, oa_number, oa_code, texto, unidades, paginas_bases')
      .order('course_id', { ascending: true })
      .order('oa_number', { ascending: true }),
  ]);

  return (
    <AppShell userEmail={user.email ?? 'docente'}>
      <CurriculumExplorer
        courses={(courses ?? []) as ExplorerCourse[]}
        documents={(documents ?? []) as ExplorerDoc[]}
        objectives={(objectives ?? []) as ExplorerObjective[]}
      />
    </AppShell>
  );
}
