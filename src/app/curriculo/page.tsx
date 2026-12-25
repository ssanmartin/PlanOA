import { redirect } from 'next/navigation';
import AppShell from '@/components/AppShell';
import CurriculumExplorer, {
  type ExplorerDoc,
} from '@/components/CurriculumExplorer';
import type {
  CursoCatalogo,
  IndicadorCurricular,
  ObjetivoCatalogo,
} from '@/lib/engine/types';
import { getAuthenticatedUser } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export default async function CurriculoPage() {
  const { supabase, user } = await getAuthenticatedUser();
  if (!user) {
    redirect('/login');
  }

  const [
    { data: coursesData },
    { data: documentsData },
    { count: objectivesTotal },
    { count: indicatorsTotal },
  ] = await Promise.all([
    supabase
      .from('curriculum_courses')
      .select(
        'id, asignatura, curso, prefijo, ciclo, plan, curso_orden, tiene_programa_pdf, programa_id, base_id, unidades'
      )
      .order('curso_orden', { ascending: true })
      .order('asignatura', { ascending: true }),
    supabase
      .from('curriculum_documents')
      .select('id, titulo, url, edicion, sha256_pdf, observaciones, fecha_repositorio')
      .order('id', { ascending: true }),
    supabase.from('curriculum_objectives').select('id', { count: 'exact', head: true }),
    supabase.from('curriculum_indicators').select('id', { count: 'exact', head: true }),
  ]);

  const courses = (coursesData ?? []) as CursoCatalogo[];
  const documents = (documentsData ?? []) as ExplorerDoc[];
  const initialCourseId =
    courses.find((c) => c.id === 'matematica_1-medio')?.id ?? courses[0]?.id ?? '';

  let initialObjectives: ObjetivoCatalogo[] = [];
  if (initialCourseId) {
    const { data: objData } = await supabase
      .from('curriculum_objectives')
      .select(
        'id, course_id, external_oa_id, oa_number, oa_code, texto, eje_nucleo, tipo_objetivo, estado_curricular, fuente_oa, oa_sort_order, unidades, paginas_bases'
      )
      .eq('course_id', initialCourseId)
      .order('oa_sort_order', { ascending: true });

    initialObjectives = (objData ?? []) as ObjetivoCatalogo[];
    const ids = initialObjectives.map((o) => o.id);
    if (ids.length > 0) {
      const { data: indData } = await supabase
        .from('curriculum_indicators')
        .select('id, objective_id, external_oa_id, indicator_number, texto, alcance, fuente_indicadores')
        .in('objective_id', ids)
        .order('indicator_number', { ascending: true });

      const indMap = new Map<number, IndicadorCurricular[]>();
      for (const ind of (indData ?? []) as IndicadorCurricular[]) {
        const list = indMap.get(ind.objective_id) ?? [];
        list.push(ind);
        indMap.set(ind.objective_id, list);
      }
      for (const o of initialObjectives) {
        const list = indMap.get(o.id) ?? [];
        o.indicadores = list;
        o.indicadores_count = list.length;
      }
    }
  }

  return (
    <AppShell userEmail={user.email ?? 'docente'}>
      <CurriculumExplorer
        courses={courses}
        documents={documents}
        totals={{
          courses: courses.length,
          documents: documents.length,
          objectives: objectivesTotal ?? 0,
          indicators: indicatorsTotal ?? 0,
        }}
        initialCourseId={initialCourseId}
        initialObjectives={initialObjectives}
      />
    </AppShell>
  );
}
