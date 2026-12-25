import { NextResponse, type NextRequest } from 'next/server';
import type { IndicadorCurricular, ObjetivoCatalogo } from '@/lib/engine/types';
import { createClient } from '@/lib/supabase/server';

const OBJ_COLUMNS =
  'id, course_id, external_oa_id, oa_number, oa_code, texto, eje_nucleo, tipo_objetivo, estado_curricular, fuente_oa, oa_sort_order, unidades, paginas_bases';

export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const { searchParams } = new URL(request.url);
  const courseId = searchParams.get('course_id')?.trim() || null;
  const ciclo = searchParams.get('ciclo')?.trim() || null;
  const plan = searchParams.get('plan')?.trim() || null;
  const asignatura = searchParams.get('asignatura')?.trim() || null;
  const curso = searchParams.get('curso')?.trim() || null;
  const tipoObjetivo = searchParams.get('tipo_objetivo')?.trim() || null;
  const ejeNucleo = searchParams.get('eje_nucleo')?.trim() || null;
  const q = searchParams.get('q')?.trim() || null;
  const includeIndicators = searchParams.get('include_indicators') === 'true';
  const searchIndicators = searchParams.get('search_indicators') === 'true';

  const [
    { data: courses, error: coursesError },
    { data: documents, error: docsError },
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

  if (coursesError) {
    return NextResponse.json({ error: coursesError.message }, { status: 500 });
  }
  if (docsError) {
    return NextResponse.json({ error: docsError.message }, { status: 500 });
  }

  const allCourses = courses ?? [];
  const totals = {
    courses: allCourses.length,
    documents: (documents ?? []).length,
    objectives: objectivesTotal ?? 0,
    indicators: indicatorsTotal ?? 0,
  };

  let matchingCourseIds: string[] | null = null;
  if (courseId) {
    matchingCourseIds = [courseId];
  } else if (ciclo || plan || asignatura || curso) {
    matchingCourseIds = allCourses
      .filter(
        (c) =>
          (!ciclo || c.ciclo === ciclo) &&
          (!plan || c.plan === plan) &&
          (!asignatura || c.asignatura === asignatura) &&
          (!curso || c.curso === curso)
      )
      .map((c) => c.id as string);
  }

  if (matchingCourseIds && matchingCourseIds.length === 0) {
    return NextResponse.json({ courses: allCourses, documents: documents ?? [], totals, objectives: [] });
  }

  let matchedFromIndicators: number[] = [];
  const safeQ = q ? q.replace(/[%_(),.]/g, '').trim() : '';
  if (safeQ && searchIndicators) {
    const { data: indHits } = await supabase
      .from('curriculum_indicators')
      .select('objective_id')
      .ilike('texto', `%${safeQ}%`)
      .limit(120);
    matchedFromIndicators = Array.from(
      new Set((indHits ?? []).map((r) => Number(r.objective_id)))
    );
  }

  let objQuery = supabase
    .from('curriculum_objectives')
    .select(OBJ_COLUMNS)
    .order('course_id', { ascending: true })
    .order('oa_sort_order', { ascending: true });

  if (matchingCourseIds) {
    objQuery = objQuery.in('course_id', matchingCourseIds);
  }
  if (tipoObjetivo) {
    objQuery = objQuery.eq('tipo_objetivo', tipoObjetivo);
  }
  if (ejeNucleo) {
    objQuery = objQuery.eq('eje_nucleo', ejeNucleo);
  }
  if (safeQ) {
    if (matchedFromIndicators.length > 0) {
      objQuery = objQuery.or(
        `oa_code.ilike.%${safeQ}%,eje_nucleo.ilike.%${safeQ}%,texto.ilike.%${safeQ}%,id.in.(${matchedFromIndicators.slice(0, 60).join(',')})`
      );
    } else {
      objQuery = objQuery.or(
        `oa_code.ilike.%${safeQ}%,eje_nucleo.ilike.%${safeQ}%,texto.ilike.%${safeQ}%`
      );
    }
    objQuery = objQuery.limit(60);
  } else if (!courseId) {
    // Keep unfiltered list responses compact and fast
    objQuery = objQuery.limit(80);
  }

  const { data: objectivesRaw, error: objError } = await objQuery;
  if (objError) {
    return NextResponse.json({ error: objError.message }, { status: 500 });
  }

  const objectives = (objectivesRaw ?? []) as ObjetivoCatalogo[];
  const objIds = objectives.map((o) => o.id);

  if (objIds.length > 0) {
    if (includeIndicators) {
      const { data: indData } = await supabase
        .from('curriculum_indicators')
        .select('id, objective_id, external_oa_id, indicator_number, texto, alcance, fuente_indicadores')
        .in('objective_id', objIds)
        .order('indicator_number', { ascending: true });

      const indMap = new Map<number, IndicadorCurricular[]>();
      for (const ind of (indData ?? []) as IndicadorCurricular[]) {
        const list = indMap.get(ind.objective_id) ?? [];
        list.push(ind);
        indMap.set(ind.objective_id, list);
      }
      for (const o of objectives) {
        const list = indMap.get(o.id) ?? [];
        o.indicadores = list;
        o.indicadores_count = list.length;
      }
    } else {
      const { data: indCounts } = await supabase
        .from('curriculum_indicators')
        .select('objective_id')
        .in('objective_id', objIds);
      const countMap = new Map<number, number>();
      for (const r of indCounts ?? []) {
        const oid = Number(r.objective_id);
        countMap.set(oid, (countMap.get(oid) ?? 0) + 1);
      }
      for (const o of objectives) {
        o.indicadores_count = countMap.get(o.id) ?? 0;
      }
    }
  }

  return NextResponse.json({
    courses: allCourses,
    documents: documents ?? [],
    totals,
    objectives,
  });
}
