/** Selección y verificación curricular desde el índice local y tablas de Supabase (1° Básico - 4° Medio + Indicadores). */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { SupabaseClient } from '@supabase/supabase-js';
import { getDataDir, leerConfiguracion } from './config';
import { extraerObjetivos } from './objetivos';
import type {
  CursoCatalogo,
  CursoCurricular,
  EntradaRuta,
  FuenteCurricularCompleta,
  IndicadorCurricular,
  IndiceCurricular,
  ObjetivoCatalogo,
  UnidadCurricular,
} from './types';

export function normalizar(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('es-CL')
    .split(/\s+/)
    .filter(Boolean)
    .join(' ');
}

/** Normaliza texto de OA tolerando diferencias editoriales menores entre viñetas ('•' vs '-') y espacios. */
export function normalizarTextoOa(texto: string): string {
  return normalizar(texto.replace(/[•●▪◦‣·]/g, ' ').replace(/(^|\s)[-–*](?=\s)/g, '$1 '));
}

let cachedIndice: IndiceCurricular | null = null;

export function leerIndice(): IndiceCurricular {
  if (cachedIndice) return cachedIndice;
  const config = leerConfiguracion();
  const relPath = config.curriculo.indice.replace(/^fuentes\//, '');
  const idxPath = path.join(getDataDir(), relPath);
  const indice = JSON.parse(fs.readFileSync(idxPath, 'utf-8')) as IndiceCurricular;
  if (indice.version !== 3) {
    throw new Error('Se requiere un índice curricular versión 3.');
  }
  cachedIndice = indice;
  return indice;
}

const MATERIA_ALIASES: Record<string, string> = {
  lenguaje: 'lengua-literatura',
  'lengua y literatura': 'lengua-literatura',
  'lenguaje y comunicacion': 'lenguaje-y-comunicacion',
  matematica: 'matematica',
  matematicas: 'matematica',
  historia: 'historia-geografia-ciencias-sociales',
  'historia, geografia y ciencias sociales': 'historia-geografia-ciencias-sociales',
  'historia geografia y ciencias sociales': 'historia-geografia-ciencias-sociales',
  ciencias: 'ciencias-naturales',
  'ciencias naturales': 'ciencias-naturales',
  ingles: 'ingles',
  artes: 'artes-visuales',
  'educacion fisica': 'educacion-fisica-y-salud',
};

function normalizarGrado(cursoTexto: string): string {
  let grado = normalizar(cursoTexto.replace(/°/g, '').replace(/º/g, ''));
  grado = grado.replace(/^(\d+)(?:ro|do|ero|to|vo|mo)\b/, '$1');
  return grado.replace(/\s+/g, '-');
}

function normalizarAsignaturaParaMatch(asigTexto: string): string {
  const n = normalizar(asigTexto);
  const alias = MATERIA_ALIASES[n] ?? n;
  return alias.replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

export function seleccionarCurso(
  indice: IndiceCurricular,
  fila: Pick<EntradaRuta, 'asignatura' | 'curso'>
): { key: string; curso: CursoCurricular } {
  const materia = normalizarAsignaturaParaMatch(fila.asignatura);
  const grado = normalizarGrado(fila.curso);
  const clave = `${materia}_${grado}`;
  const curso = indice.cursos[clave];
  if (!curso) {
    throw new Error(
      `Asignatura/curso no disponible en el índice PDF local: ${fila.asignatura} / ${fila.curso}.`
    );
  }
  return { key: clave, curso };
}

export function numeroOa(codigo: string, curso: CursoCurricular): string {
  const m = /^(?:(MA07|MA08|MA1M|MA2M|LE07|LE08|LE1M|LE2M|HI07|HI08|HI1M|HI2M)\s+)?(?:OA\s*)?0*(\d+)$/.exec(
    codigo.toUpperCase().trim()
  );
  if (!m) {
    throw new Error(`Código OA inválido para ${curso.prefijo}: ${codigo}`);
  }
  if (m[1] && m[1] !== curso.prefijo) {
    throw new Error(`Código OA inválido para ${curso.prefijo}: ${codigo}`);
  }
  const num = String(Number.parseInt(m[2], 10));
  if (!(num in curso.objetivos)) {
    throw new Error(`Código OA inválido para ${curso.prefijo}: ${codigo}`);
  }
  return num;
}

export function resolverObjetivos(
  fila: EntradaRuta,
  indice: IndiceCurricular = leerIndice()
): EntradaRuta {
  const { curso } = seleccionarCurso(indice, fila);
  const resultado: EntradaRuta = { ...fila };
  const vistos = new Set<string>();

  for (const oa of extraerObjetivos(fila, true)) {
    let numero: string;
    if (oa.codigo) {
      numero = numeroOa(oa.codigo, curso);
    } else {
      const targetNorm = normalizar(oa.texto);
      const candidatos = Object.entries(curso.objetivos)
        .filter(([, obj]) => normalizar(obj.texto) === targetNorm)
        .map(([n]) => n);
      if (candidatos.length !== 1) {
        throw new Error(
          `${oa.id}: escribe el código oficial y deja oa_texto vacío para recuperarlo automáticamente.`
        );
      }
      numero = candidatos[0];
    }

    const oficial = curso.objetivos[numero].texto;
    if (oa.texto && normalizar(oa.texto) !== normalizar(oficial)) {
      throw new Error(
        `${oa.id}: el texto difiere del OA ${numero} de las Bases incluidas. ` +
          'Revisa la diferencia o deja el texto vacío para usar el del repositorio.'
      );
    }
    if (vistos.has(numero)) {
      throw new Error(`OA duplicado: ${numero}`);
    }
    vistos.add(numero);

    const sufijo = oa.id === 'oa_1' ? '' : `_${oa.id.split('_')[1]}`;
    resultado[`oa_codigo${sufijo}`] = `${curso.prefijo} OA ${String(Number.parseInt(numero, 10)).padStart(2, '0')}`;
    resultado[`oa_texto${sufijo}`] = oficial;
  }

  return resultado;
}

/** Busca un curso del catálogo (1° Básico - 4° Medio) tolerando alias y tildes. */
export function matchCursoCatalogo(
  courses: CursoCatalogo[],
  asignatura: string,
  curso: string
): CursoCatalogo | null {
  const targetAsig = normalizarAsignaturaParaMatch(asignatura);
  const targetGrado = normalizarGrado(curso);
  const exactId = `${targetAsig}_${targetGrado}`;
  const byId = courses.find((c) => c.id === exactId);
  if (byId) return byId;

  const targetAsigPlain = normalizar(asignatura);
  const byPair = courses.find(
    (c) =>
      (normalizarAsignaturaParaMatch(c.asignatura) === targetAsig ||
        normalizar(c.asignatura) === targetAsigPlain) &&
      normalizarGrado(c.curso) === targetGrado
  );
  if (byPair) return byPair;

  // Fallback for "Lenguaje" in 1°-6° básico (Lenguaje y Comunicación) vs 7°-2°M (Lengua y Literatura)
  if (targetAsigPlain === 'lenguaje') {
    return (
      courses.find(
        (c) =>
          (c.id.startsWith('lenguaje-y-comunicacion_') || c.id.startsWith('lengua-literatura_')) &&
          normalizarGrado(c.curso) === targetGrado
      ) ?? null
    );
  }
  return null;
}

/** Resuelve un OA por código completo, ID externo, código corto numérico ("OA 03") o texto oficial. */
export function matchObjetivoCatalogo(
  objectives: ObjetivoCatalogo[],
  codigo: string | null,
  texto: string
): ObjetivoCatalogo {
  if (codigo) {
    const codeNorm = normalizar(codigo);
    const codeCompact = codeNorm.replace(/[^a-z0-9]/g, '');

    // 1. Exact oa_code or external_oa_id match
    const exact = objectives.find(
      (o) =>
        normalizar(o.oa_code) === codeNorm ||
        o.oa_code.toLowerCase().replace(/[^a-z0-9]/g, '') === codeCompact ||
        (o.external_oa_id && normalizar(o.external_oa_id) === codeNorm)
    );
    if (exact) return exact;

    // 2. Short numeric OA code (e.g. "OA 03", "OA3", "3", "MA1M OA 3")
    const mNum = /^(?:[A-Z0-9-]+\s+)?(?:OA\s*)?0*(\d+)$/.exec(codigo.toUpperCase().trim());
    if (mNum) {
      const n = Number.parseInt(mNum[1], 10);
      const byNum = objectives.filter(
        (o) => o.oa_number === n && o.tipo_objetivo === 'conocimiento'
      );
      if (byNum.length === 1) return byNum[0];
    }

    // 3. Short habilidad/actitud letter code (e.g. "OAH a", "OAA B")
    const mLet = /^(?:[A-Z0-9-]+\s+)?(OAH|OAA)\s+([A-Z])$/.exec(codigo.toUpperCase().trim());
    if (mLet) {
      const targetSuffix = `${mLet[1]} ${mLet[2]}`.toLowerCase();
      const byLet = objectives.find((o) => o.oa_code.toLowerCase().endsWith(targetSuffix));
      if (byLet) return byLet;
    }

    throw new Error(`Código OA inválido o no encontrado en este curso: ${codigo}`);
  }

  const targetText = normalizarTextoOa(texto);
  const candidates = objectives.filter((o) => normalizarTextoOa(o.texto) === targetText);
  if (candidates.length === 1) return candidates[0];
  throw new Error('Escribe el código oficial del OA y deja oa_texto vacío para recuperarlo automáticamente.');
}

export async function resolverObjetivosDesdeSupabase(
  supabase: SupabaseClient,
  fila: EntradaRuta
): Promise<{
  filaResuelta: EntradaRuta;
  course: CursoCatalogo;
  matchedObjectives: ObjetivoCatalogo[];
}> {
  const { data: coursesData, error: coursesError } = await supabase
    .from('curriculum_courses')
    .select(
      'id, asignatura, curso, prefijo, ciclo, plan, curso_orden, tiene_programa_pdf, programa_id, base_id, paginas_orientaciones, paginas_transversales, unidades'
    )
    .order('curso_orden', { ascending: true });

  if (coursesError) {
    throw new Error(`No se pudo consultar el catálogo de cursos en Supabase: ${coursesError.message}`);
  }

  const courses = (coursesData ?? []) as CursoCatalogo[];
  const course = matchCursoCatalogo(courses, fila.asignatura, fila.curso);
  if (!course) {
    throw new Error(
      `Asignatura/curso no disponible en el catálogo: ${fila.asignatura} / ${fila.curso}.`
    );
  }

  const { data: objData, error: objError } = await supabase
    .from('curriculum_objectives')
    .select(
      'id, course_id, external_oa_id, oa_number, oa_code, texto, eje_nucleo, tipo_objetivo, estado_curricular, fuente_oa, oa_sort_order, unidades, paginas_bases'
    )
    .eq('course_id', course.id)
    .order('oa_sort_order', { ascending: true });

  if (objError) {
    throw new Error(`No se pudieron cargar los OA de ${course.id}: ${objError.message}`);
  }

  const objectives = (objData ?? []) as ObjetivoCatalogo[];
  const resultado: EntradaRuta = {
    ...fila,
    asignatura: course.asignatura,
    curso: course.curso,
  };
  const vistos = new Set<number>();
  const matchedObjectives: ObjetivoCatalogo[] = [];

  for (const oa of extraerObjetivos(fila, true)) {
    const matched = matchObjetivoCatalogo(objectives, oa.codigo, oa.texto);
    if (oa.texto && normalizarTextoOa(oa.texto) !== normalizarTextoOa(matched.texto)) {
      throw new Error(
        `${oa.id}: el texto difiere del OA oficial ${matched.oa_code}. ` +
          'Revisa la diferencia o deja el texto vacío para usar el del repositorio.'
      );
    }
    if (vistos.has(matched.id)) {
      throw new Error(`OA duplicado: ${matched.oa_code}`);
    }
    vistos.add(matched.id);
    matchedObjectives.push(matched);

    const sufijo = oa.id === 'oa_1' ? '' : `_${oa.id.split('_')[1]}`;
    resultado[`oa_codigo${sufijo}`] = matched.oa_code;
    resultado[`oa_texto${sufijo}`] = matched.texto;
  }

  return { filaResuelta: resultado, course, matchedObjectives };
}

function sha256(text: string): string {
  return crypto.createHash('sha256').update(text, 'utf-8').digest('hex');
}

export function formatearFuenteIndicadores(
  course: Pick<CursoCatalogo, 'id' | 'asignatura' | 'curso' | 'ciclo' | 'plan'>,
  matchedObjectives: ObjetivoCatalogo[],
  indicatorsByObjective: Map<number, IndicadorCurricular[]>,
  fechaRepositorio: string
): FuenteCurricularCompleta {
  const alcanceLabel: Record<string, string> = {
    objective: 'objetivo',
    mixed: 'mixto',
    unit: 'unidad',
  };

  const bloques = matchedObjectives.map((oa) => {
    const inds = indicatorsByObjective.get(oa.id) ?? [];
    const meta = [
      `Código: ${oa.oa_code}`,
      oa.external_oa_id ? `ID OA: ${oa.external_oa_id}` : null,
      oa.eje_nucleo ? `Eje / Núcleo: ${oa.eje_nucleo}` : null,
      `Tipo: ${oa.tipo_objetivo}`,
      `Estado curricular: ${oa.estado_curricular}`,
      oa.fuente_oa ? `Fuente OA: ${oa.fuente_oa}` : null,
    ]
      .filter(Boolean)
      .join(' | ');

    const header = `${oa.oa_code}\n${meta}\nTexto oficial:\n${oa.texto}`;
    if (inds.length === 0) {
      return header;
    }
    const indLines = inds.map(
      (ind) =>
        `  ${ind.indicator_number}. [${alcanceLabel[ind.alcance] ?? ind.alcance}] ${ind.texto}`
    );
    const fuentesInd = Array.from(new Set(inds.map((i) => i.fuente_indicadores)));
    return `${header}\nIndicadores de evaluación (${inds.length}):\n${indLines.join('\n')}\nFuente indicadores: ${fuentesInd.join(', ')}`;
  });

  const texto = bloques.join('\n\n');
  const firstIndUrl =
    matchedObjectives
      .flatMap((oa) => indicatorsByObjective.get(oa.id) ?? [])
      .map((i) => i.fuente_indicadores)
      .find(Boolean) ??
    matchedObjectives.map((o) => o.fuente_oa).find(Boolean) ??
    'https://www.curriculumnacional.cl/';

  return {
    id: `indicadores_${course.id}`,
    titulo: `Objetivos e Indicadores de Evaluación MINEDUC — ${course.asignatura} ${course.curso}`,
    url: firstIndUrl,
    edicion: `Currículo Nacional (${course.ciclo} · ${course.plan === 'plan_diferenciado_hc' ? 'Plan Diferenciado HC' : 'Plan Común'})`,
    sha256_pdf: null,
    sha256_texto: sha256(texto),
    paginas: [],
    fecha_repositorio: fechaRepositorio,
    texto,
    objetivos_seleccionados: matchedObjectives.map((oa) => ({
      codigo: oa.oa_code,
      texto: oa.texto,
      external_oa_id: oa.external_oa_id,
      eje_nucleo: oa.eje_nucleo,
      tipo_objetivo: oa.tipo_objetivo,
      estado_curricular: oa.estado_curricular,
      fuente_oa: oa.fuente_oa,
      paginas_bases: oa.paginas_bases,
      unidades: oa.unidades,
    })),
  };
}

export async function cargarFuentesDesdeSupabase(
  supabase: SupabaseClient,
  fila: EntradaRuta,
  options: {
    course?: CursoCatalogo;
    matchedObjectives?: ObjetivoCatalogo[];
    maxCaracteresTotal?: number;
  } = {}
): Promise<{
  filaResuelta: EntradaRuta;
  fuentes: FuenteCurricularCompleta[];
}> {
  const config = leerConfiguracion();
  const maxCaracteresTotal = options.maxCaracteresTotal ?? config.curriculo.max_caracteres_total;
  if (!Number.isInteger(maxCaracteresTotal) || maxCaracteresTotal < 1) {
    throw new Error('max_caracteres_total debe ser positivo.');
  }

  const resolved =
    options.course && options.matchedObjectives
      ? { filaResuelta: fila, course: options.course, matchedObjectives: options.matchedObjectives }
      : await resolverObjetivosDesdeSupabase(supabase, fila);

  const { filaResuelta, course, matchedObjectives } = resolved;
  const objectiveIds = matchedObjectives.map((o) => o.id);

  // Always load official evaluation indicators linked to selected OAs
  const indicatorsByObjective = new Map<number, IndicadorCurricular[]>();
  if (objectiveIds.length > 0) {
    const { data: indData, error: indError } = await supabase
      .from('curriculum_indicators')
      .select('id, objective_id, external_oa_id, indicator_number, texto, alcance, fuente_indicadores')
      .in('objective_id', objectiveIds)
      .order('indicator_number', { ascending: true });

    if (indError) {
      throw new Error(`No se pudieron cargar los indicadores de evaluación: ${indError.message}`);
    }
    for (const row of (indData ?? []) as IndicadorCurricular[]) {
      const arr = indicatorsByObjective.get(row.objective_id) ?? [];
      arr.push(row);
      indicatorsByObjective.set(row.objective_id, arr);
    }
  }

  const fechaRepo = new Date().toISOString().slice(0, 10);
  const fuentes: FuenteCurricularCompleta[] = [];

  if (course.tiene_programa_pdf && course.programa_id && course.base_id) {
    const unidadesList = (course.unidades ?? []) as UnidadCurricular[];
    const oaNums = new Set(
      matchedObjectives
        .map((o) => o.oa_number)
        .filter((n): n is number => typeof n === 'number')
    );
    const unidades = unidadesList.filter((u) => u.oa_numeros.some((n) => oaNums.has(n)));

    const paginasPrograma = Array.from(
      new Set([
        ...(course.paginas_orientaciones ?? []),
        ...(course.paginas_transversales ?? []),
        ...unidades.flatMap((u) => [...u.paginas_programa, ...u.paginas_horas]),
      ])
    ).sort((a, b) => a - b);

    const paginasBase = Array.from(
      new Set(matchedObjectives.flatMap((r) => r.paginas_bases ?? []))
    ).sort((a, b) => a - b);

    const docIds = [course.programa_id, course.base_id];
    const { data: docRows, error: docError } = await supabase
      .from('curriculum_documents')
      .select('id, titulo, url, edicion, sha256_pdf, fecha_repositorio')
      .in('id', docIds);

    if (docError) {
      throw new Error(`No se pudieron cargar metadatos curriculares: ${docError.message}`);
    }
    const docMap = new Map((docRows ?? []).map((r) => [r.id as string, r]));

    if (paginasPrograma.length > 0) {
      const { data: pageRows, error: pageError } = await supabase
        .from('curriculum_pages')
        .select('page_number, texto')
        .eq('document_id', course.programa_id)
        .in('page_number', paginasPrograma)
        .order('page_number', { ascending: true });

      if (pageError) {
        throw new Error(`No se pudieron cargar las páginas del programa: ${pageError.message}`);
      }
      const pageTextMap = new Map<number, string>();
      for (const row of pageRows ?? []) {
        pageTextMap.set(Number(row.page_number), String(row.texto));
      }
      const progDoc = docMap.get(course.programa_id);
      if (progDoc) {
        const progText = paginasPrograma
          .map((p) => `[Página PDF ${p}]\n${pageTextMap.get(p) ?? ''}`)
          .join('\n\n');
        fuentes.push({
          id: course.programa_id,
          titulo: String(progDoc.titulo),
          url: String(progDoc.url),
          edicion: String(progDoc.edicion),
          sha256_pdf: String(progDoc.sha256_pdf),
          sha256_texto: sha256(progText),
          paginas: paginasPrograma,
          fecha_repositorio: String(progDoc.fecha_repositorio),
          texto: progText,
          unidades_referencia: unidades,
        });
      }
    }

    const baseDoc = docMap.get(course.base_id);
    if (baseDoc) {
      const baseText = matchedObjectives.map((r) => `${r.oa_code}\n${r.texto}`).join('\n\n');
      fuentes.push({
        id: course.base_id,
        titulo: String(baseDoc.titulo),
        url: String(baseDoc.url),
        edicion: String(baseDoc.edicion),
        sha256_pdf: String(baseDoc.sha256_pdf),
        sha256_texto: sha256(baseText),
        paginas: paginasBase,
        fecha_repositorio: String(baseDoc.fecha_repositorio),
        texto: baseText,
        objetivos_seleccionados: matchedObjectives.map((r) => ({
          codigo: r.oa_code,
          texto: r.texto,
          external_oa_id: r.external_oa_id,
          eje_nucleo: r.eje_nucleo,
          tipo_objetivo: r.tipo_objetivo,
          estado_curricular: r.estado_curricular,
          fuente_oa: r.fuente_oa,
          paginas_bases: r.paginas_bases,
          unidades: r.unidades,
        })),
      });
    }

    // Append official evaluation indicators when available
    const totalIndicators = Array.from(indicatorsByObjective.values()).reduce(
      (acc, arr) => acc + arr.length,
      0
    );
    if (totalIndicators > 0) {
      fuentes.push(
        formatearFuenteIndicadores(course, matchedObjectives, indicatorsByObjective, fechaRepo)
      );
    }
  } else {
    // Catalog-backed course (1° Básico - 4° Medio without full PDF text stored)
    fuentes.push(
      formatearFuenteIndicadores(course, matchedObjectives, indicatorsByObjective, fechaRepo)
    );
  }

  const totalChars = fuentes.reduce((acc, f) => acc + f.texto.length, 0);
  if (totalChars > maxCaracteresTotal) {
    throw new Error(
      'El contexto supera el límite configurado. No se truncaron objetivos ni fuentes.'
    );
  }

  return { filaResuelta, fuentes };
}
