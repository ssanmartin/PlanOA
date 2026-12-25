import { describe, expect, it } from 'vitest';
import {
  formatearFuenteIndicadores,
  leerIndice,
  matchCursoCatalogo,
  matchObjetivoCatalogo,
  normalizarTextoOa,
  numeroOa,
  resolverObjetivos,
  seleccionarCurso,
} from '../curriculo';
import type {
  CursoCatalogo,
  EntradaRuta,
  IndicadorCurricular,
  ObjetivoCatalogo,
} from '../types';

const baseEntrada: EntradaRuta = {
  id_ruta: '001',
  asignatura: 'Matemática',
  curso: '1° medio',
  oa_codigo: 'OA 03',
  oa_texto: null,
  producto: null,
  contexto: null,
  recursos_disponibles: null,
  horas_pedagogicas: null,
  ejercicios_por_oa: null,
  incluir_figuras: false,
};

describe('curriculo (PDF index)', () => {
  const indice = leerIndice();

  it('resolves aliases for asignatura and curso', () => {
    expect(seleccionarCurso(indice, { asignatura: 'Matemáticas', curso: '1ro medio' }).curso.prefijo).toBe('MA1M');
    expect(seleccionarCurso(indice, { asignatura: 'Lenguaje', curso: '7mo basico' }).curso.prefijo).toBe('LE07');
    expect(seleccionarCurso(indice, { asignatura: 'Historia', curso: '2° medio' }).curso.prefijo).toBe('HI2M');
  });

  it('parses OA codes with or without prefix', () => {
    const { curso } = seleccionarCurso(indice, baseEntrada);
    expect(numeroOa('OA 03', curso)).toBe('3');
    expect(numeroOa('MA1M OA 3', curso)).toBe('3');
    expect(() => numeroOa('HI1M OA 03', curso)).toThrow();
    expect(() => numeroOa('OA 99', curso)).toThrow();
  });

  it('resolves official OA text when oa_texto is omitted', () => {
    const resolved = resolverObjetivos(baseEntrada, indice);
    expect(resolved.oa_codigo).toBe('MA1M OA 03');
    expect(resolved.oa_texto).toContain('productos notables');
  });

  it('rejects mismatched official OA text and duplicate OAs', () => {
    expect(() =>
      resolverObjetivos({ ...baseEntrada, oa_texto: 'Texto alterado que no coincide.' }, indice)
    ).toThrow(/difiere/);
    expect(() =>
      resolverObjetivos({ ...baseEntrada, oa_codigo_2: 'MA1M OA 03', oa_texto_2: null }, indice)
    ).toThrow(/duplicado/i);
  });
});

describe('curriculo (Supabase full catalog + indicadores)', () => {
  const courses: CursoCatalogo[] = [
    {
      id: 'matematica_1-medio',
      asignatura: 'Matemática',
      curso: '1° Medio',
      prefijo: 'MA1M',
      ciclo: 'Media',
      plan: 'plan_comun',
      curso_orden: 9,
      tiene_programa_pdf: true,
      programa_id: 'matematica_1-medio',
      base_id: 'bases_7basico_2medio',
      unidades: [],
    },
    {
      id: 'lenguaje-y-comunicacion_3-basico',
      asignatura: 'Lenguaje y Comunicación',
      curso: '3° Básico',
      prefijo: 'LE03',
      ciclo: 'Básica',
      plan: 'plan_comun',
      curso_orden: 3,
      tiene_programa_pdf: false,
      programa_id: null,
      base_id: null,
      unidades: [],
    },
    {
      id: 'biologia-celular-y-molecular_3-medio',
      asignatura: 'Biología Celular y Molecular',
      curso: '3° Medio',
      prefijo: 'CN-BCMO-3y4-OAC-01',
      ciclo: 'Media',
      plan: 'plan_diferenciado_hc',
      curso_orden: 11,
      tiene_programa_pdf: false,
      programa_id: null,
      base_id: null,
      unidades: [],
    },
  ];

  const objectives: ObjetivoCatalogo[] = [
    {
      id: 1,
      course_id: 'matematica_1-medio',
      external_oa_id: 'CL_MAT_1M_AYF_OA03',
      oa_number: 3,
      oa_code: 'MA1M OA 03',
      texto: 'Desarrollar los productos notables: • Transformando productos en sumas.',
      eje_nucleo: 'Álgebra y funciones',
      tipo_objetivo: 'conocimiento',
      estado_curricular: 'vigente',
      fuente_oa: 'https://www.curriculumnacional.cl/example-oa03',
      oa_sort_order: 3,
      unidades: [1],
      paginas_bases: [121],
    },
    {
      id: 2,
      course_id: 'matematica_1-medio',
      external_oa_id: 'CL_MAT_1M_OAHA',
      oa_number: null,
      oa_code: 'MA1M OAH a',
      texto: 'Resolver problemas utilizando estrategias.',
      eje_nucleo: 'Resolver problemas',
      tipo_objetivo: 'habilidad',
      estado_curricular: 'vigente',
      fuente_oa: 'https://www.curriculumnacional.cl/example-oaha',
      oa_sort_order: 1001,
      unidades: [],
      paginas_bases: [],
    },
    {
      id: 3,
      course_id: 'matematica_1-medio',
      external_oa_id: 'CL_MAT_1M_OAAB',
      oa_number: null,
      oa_code: 'MA1M OAA B',
      texto: 'Demostrar curiosidad e interés.',
      eje_nucleo: 'Actitudes',
      tipo_objetivo: 'actitud',
      estado_curricular: 'vigente',
      fuente_oa: 'https://www.curriculumnacional.cl/example-oaab',
      oa_sort_order: 2002,
      unidades: [],
      paginas_bases: [],
    },
    {
      id: 4,
      course_id: 'biologia-celular-y-molecular_3-medio',
      external_oa_id: 'CL_BLCLML_3M_OA01',
      oa_number: 1,
      oa_code: 'CN-BCMO-3y4-OAC-01',
      texto: 'Investigar el desarrollo del conocimiento científico en biología celular.',
      eje_nucleo: null,
      tipo_objetivo: 'conocimiento',
      estado_curricular: 'vigente',
      fuente_oa: 'https://www.curriculumnacional.cl/example-bcmo',
      oa_sort_order: 1,
      unidades: [],
      paginas_bases: [],
    },
  ];

  it('matches catalog courses across 1° Básico - 4° Medio and aliases', () => {
    expect(matchCursoCatalogo(courses, 'Matemáticas', '1ro medio')?.id).toBe('matematica_1-medio');
    expect(matchCursoCatalogo(courses, 'Lenguaje', '3° básico')?.id).toBe('lenguaje-y-comunicacion_3-basico');
    expect(matchCursoCatalogo(courses, 'Biología Celular y Molecular', '3° Medio')?.id).toBe(
      'biologia-celular-y-molecular_3-medio'
    );
    expect(matchCursoCatalogo(courses, 'Astronomía', '3° Medio')).toBeNull();
  });

  it('matches numeric, lettered (OAH/OAA), external ID, and differentiated OAC codes', () => {
    expect(matchObjetivoCatalogo(objectives, 'OA 03', '').oa_code).toBe('MA1M OA 03');
    expect(matchObjetivoCatalogo(objectives, 'CL_MAT_1M_AYF_OA03', '').oa_code).toBe('MA1M OA 03');
    expect(matchObjetivoCatalogo(objectives, 'OAH a', '').oa_code).toBe('MA1M OAH a');
    expect(matchObjetivoCatalogo(objectives, 'MA1M OAA B', '').oa_code).toBe('MA1M OAA B');
    expect(matchObjetivoCatalogo(objectives, 'CN-BCMO-3y4-OAC-01', '').external_oa_id).toBe(
      'CL_BLCLML_3M_OA01'
    );
  });

  it('tolerates bullet character differences when normalizing OA text', () => {
    expect(normalizarTextoOa('Desarrollar: • Paso uno.')).toBe(
      normalizarTextoOa('Desarrollar: - Paso uno.')
    );
  });

  it('formats indicator-backed curricular sources cleanly', () => {
    const indMap = new Map<number, IndicadorCurricular[]>([
      [
        4,
        [
          {
            id: 10,
            objective_id: 4,
            external_oa_id: 'CL_BLCLML_3M_OA01',
            indicator_number: 1,
            texto: 'Analizan evidencia experimental sobre la teoría celular.',
            alcance: 'objective',
            fuente_indicadores: 'https://www.curriculumnacional.cl/prog.pdf',
          },
        ],
      ],
    ]);
    const fuente = formatearFuenteIndicadores(courses[2], [objectives[3]], indMap, '2026-12-25');
    expect(fuente.id).toBe('indicadores_biologia-celular-y-molecular_3-medio');
    expect(fuente.sha256_pdf).toBeNull();
    expect(fuente.texto).toContain('CN-BCMO-3y4-OAC-01');
    expect(fuente.texto).toContain('Analizan evidencia experimental');
    expect(fuente.sha256_texto).toMatch(/^[a-f0-9]{64}$/);
  });
});
