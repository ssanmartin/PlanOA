/** Selección y verificación curricular desde el índice local y curriculum_pages en Supabase. */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { SupabaseClient } from '@supabase/supabase-js';
import { getDataDir, leerConfiguracion } from './config';
import { extraerObjetivos } from './objetivos';
import type {
  CursoCurricular,
  EntradaRuta,
  FuenteCurricularCompleta,
  IndiceCurricular,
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
  matematica: 'matematica',
  matematicas: 'matematica',
  historia: 'historia-geografia-ciencias-sociales',
  'historia, geografia y ciencias sociales': 'historia-geografia-ciencias-sociales',
  'historia geografia y ciencias sociales': 'historia-geografia-ciencias-sociales',
};

export function seleccionarCurso(
  indice: IndiceCurricular,
  fila: Pick<EntradaRuta, 'asignatura' | 'curso'>
): { key: string; curso: CursoCurricular } {
  const asignaturaNorm = normalizar(fila.asignatura);
  const materia = MATERIA_ALIASES[asignaturaNorm] ?? asignaturaNorm;
  let grado = normalizar(fila.curso.replace(/°/g, '').replace(/º/g, ''));
  grado = grado.replace(/^(7|8)(?:mo|vo)\b/, '$1');
  grado = grado.replace(/^(1|2)(?:ro|do|ero)\b/, '$1').replace(/\s+/g, '-');
  const clave = `${materia}_${grado}`;
  const curso = indice.cursos[clave];
  if (!curso) {
    throw new Error(
      `Asignatura/curso no disponible: ${fila.asignatura} / ${fila.curso}. ` +
        'Usa Matemática, Lenguaje o Historia y 7° básico, 8° básico, 1° medio o 2° medio.'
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

export async function cargarFuentesDesdeSupabase(
  supabase: SupabaseClient,
  fila: EntradaRuta,
  indice: IndiceCurricular = leerIndice(),
  maxCaracteresTotal = leerConfiguracion().curriculo.max_caracteres_total
): Promise<FuenteCurricularCompleta[]> {
  const { curso } = seleccionarCurso(indice, fila);
  const numeros = extraerObjetivos(fila).map((o) => {
    if (!o.codigo) throw new Error(`Falta código OA resuelto para ${o.id}`);
    return numeroOa(o.codigo, curso);
  });
  const numInts = new Set(numeros.map((n) => Number.parseInt(n, 10)));
  const unidades = curso.unidades.filter((u) => u.oa_numeros.some((n) => numInts.has(n)));
  const referencias = numeros.map((n) => ({
    ...curso.objetivos[n],
    codigo: `${curso.prefijo} OA ${String(Number.parseInt(n, 10)).padStart(2, '0')}`,
  }));

  const paginasPrograma = Array.from(
    new Set([
      ...curso.paginas_orientaciones,
      ...curso.paginas_transversales,
      ...unidades.flatMap((u) => [...u.paginas_programa, ...u.paginas_horas]),
    ])
  ).sort((a, b) => a - b);

  const paginasBase = Array.from(
    new Set(referencias.flatMap((r) => r.paginas_bases))
  ).sort((a, b) => a - b);

  // Fetch document metadata from Supabase (falls back to index values if missing)
  const docIds = [curso.programa_id, curso.base_id];
  const { data: docRows, error: docError } = await supabase
    .from('curriculum_documents')
    .select('id, titulo, url, edicion, sha256_pdf, fecha_repositorio')
    .in('id', docIds);

  if (docError) {
    throw new Error(`No se pudieron cargar los metadatos curriculares desde Supabase: ${docError.message}`);
  }

  const docMap = new Map(
    (docRows ?? []).map((row) => [row.id as string, row])
  );

  // Fetch required program pages from Supabase
  const { data: pageRows, error: pageError } = await supabase
    .from('curriculum_pages')
    .select('page_number, texto')
    .eq('document_id', curso.programa_id)
    .in('page_number', paginasPrograma)
    .order('page_number', { ascending: true });

  if (pageError) {
    throw new Error(`No se pudieron cargar las páginas del programa desde Supabase: ${pageError.message}`);
  }

  const pageTextMap = new Map<number, string>();
  for (const row of pageRows ?? []) {
    pageTextMap.set(Number(row.page_number), String(row.texto));
  }

  const missingPages = paginasPrograma.filter((p) => !pageTextMap.has(p));
  if (missingPages.length > 0) {
    throw new Error(
      `Faltan páginas del programa ${curso.programa_id} en Supabase: ${missingPages.join(', ')}`
    );
  }

  const fuentes: FuenteCurricularCompleta[] = [];
  for (const [id, seleccion] of [
    [curso.programa_id, paginasPrograma],
    [curso.base_id, paginasBase],
  ] as const) {
    const dbDoc = docMap.get(id);
    const idxDoc = indice.documentos[id];
    const textoFuente =
      id === curso.base_id
        ? referencias.map((r) => `${r.codigo}\n${r.texto}`).join('\n\n')
        : seleccion.map((p) => `[Página PDF ${p}]\n${pageTextMap.get(p) ?? ''}`).join('\n\n');

    const sha256Texto = crypto.createHash('sha256').update(textoFuente, 'utf-8').digest('hex');

    fuentes.push({
      id,
      titulo: (dbDoc?.titulo as string | undefined) ?? idxDoc.titulo,
      url: (dbDoc?.url as string | undefined) ?? idxDoc.url,
      edicion: (dbDoc?.edicion as string | undefined) ?? idxDoc.edicion,
      sha256_pdf: (dbDoc?.sha256_pdf as string | undefined) ?? idxDoc.sha256_pdf,
      sha256_texto: sha256Texto,
      paginas: [...seleccion],
      fecha_repositorio: (dbDoc?.fecha_repositorio as string | undefined) ?? indice.fecha,
      texto: textoFuente,
    });
  }

  fuentes[0].unidades_referencia = unidades;
  fuentes[1].objetivos_seleccionados = referencias;

  if (!Number.isInteger(maxCaracteresTotal) || maxCaracteresTotal < 1) {
    throw new Error('max_caracteres_total debe ser positivo.');
  }
  const totalChars = fuentes.reduce((acc, f) => acc + f.texto.length, 0);
  if (totalChars > maxCaracteresTotal) {
    throw new Error(
      'El contexto supera el límite configurado. No se truncaron objetivos ni fuentes.'
    );
  }

  return fuentes;
}
