import { describe, expect, it } from 'vitest';
import { leerIndice, numeroOa, resolverObjetivos, seleccionarCurso } from '../curriculo';
import type { EntradaRuta } from '../types';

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

describe('curriculo', () => {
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
