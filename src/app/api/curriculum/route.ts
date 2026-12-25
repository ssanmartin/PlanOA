import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';

export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const { searchParams } = new URL(request.url);
  const asignatura = searchParams.get('asignatura')?.trim() || null;
  const curso = searchParams.get('curso')?.trim() || null;
  const q = searchParams.get('q')?.trim() || null;

  const { data: courses, error: coursesError } = await supabase
    .from('curriculum_courses')
    .select('id, asignatura, curso, prefijo, programa_id, base_id, unidades')
    .order('asignatura', { ascending: true })
    .order('curso', { ascending: true });

  if (coursesError) {
    return NextResponse.json({ error: coursesError.message }, { status: 500 });
  }

  const { data: documents, error: docsError } = await supabase
    .from('curriculum_documents')
    .select('id, titulo, url, edicion, sha256_pdf, observaciones, fecha_repositorio')
    .order('id', { ascending: true });

  if (docsError) {
    return NextResponse.json({ error: docsError.message }, { status: 500 });
  }

  let matchingCourseIds: string[] | null = null;
  if (asignatura || curso) {
    matchingCourseIds = (courses ?? [])
      .filter((c) => (!asignatura || c.asignatura === asignatura) && (!curso || c.curso === curso))
      .map((c) => c.id as string);
  }

  let objQuery = supabase
    .from('curriculum_objectives')
    .select('id, course_id, oa_number, oa_code, texto, unidades, paginas_bases')
    .order('course_id', { ascending: true })
    .order('oa_number', { ascending: true });

  if (matchingCourseIds) {
    if (matchingCourseIds.length === 0) {
      return NextResponse.json({ courses: courses ?? [], documents: documents ?? [], objectives: [] });
    }
    objQuery = objQuery.in('course_id', matchingCourseIds);
  }

  if (q) {
    const safeQ = q.replace(/[%_(),.]/g, '').trim();
    if (safeQ) {
      objQuery = objQuery.or(`oa_code.ilike.%${safeQ}%,texto.ilike.%${safeQ}%`);
    }
  }

  const { data: objectives, error: objError } = await objQuery;
  if (objError) {
    return NextResponse.json({ error: objError.message }, { status: 500 });
  }

  return NextResponse.json({
    courses: courses ?? [],
    documents: documents ?? [],
    objectives: objectives ?? [],
  });
}
