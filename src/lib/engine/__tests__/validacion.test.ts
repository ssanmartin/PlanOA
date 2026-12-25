import { describe, expect, it } from 'vitest';
import { crearPaqueteDemo } from '../demo';
import { cargarSchema } from '../prompts';
import { origenDefiniciones, validarContenido } from '../validacion';

describe('schema y validacion', () => {
  it('compiles strict schemas recursively with and without optional sections', () => {
    const full = cargarSchema({ incluirRevisionDocente: true, incluirFiguras: true });
    expect(JSON.stringify(full)).not.toContain('x-prompt');
    expect((full.properties as Record<string, unknown>).revision_docente).toBeDefined();

    const minimal = cargarSchema({ incluirRevisionDocente: false, incluirFiguras: false });
    expect((minimal.properties as Record<string, unknown>).revision_docente).toBeUndefined();
    const defs = minimal.$defs as Record<string, unknown>;
    expect(defs.balanza).toBeUndefined();
    expect(defs.solucion).toBeUndefined();
  });

  it('validates the v1.7.0 demo route strictly (180 min)', () => {
    const demo = crearPaqueteDemo();
    const schema = cargarSchema({ incluirRevisionDocente: true, incluirFiguras: true });
    const res = validarContenido(demo.contenido, schema, demo.entrada);
    expect(res.minutosTotales).toBe(180);
    expect(res.ejerciciosPorOa).toEqual({ oa_1: 4 });
    expect(res.figurasPorEtapa?.etapa_1).toBe(1);
    expect(res.figurasPorEtapa?.etapa_2).toBe(3);
    expect(origenDefiniciones(demo.entrada)).toEqual({
      titulo: 'propuesto_por_modelo',
      producto: 'aportado',
      horas_pedagogicas: 'aportado',
    });
  });

  it('rejects tampered user fields, time mismatch, and missing solutions', () => {
    const schema = cargarSchema({ incluirRevisionDocente: true, incluirFiguras: true });

    const d1 = crearPaqueteDemo();
    d1.contenido.definiciones.horas_pedagogicas = 5;
    expect(() => validarContenido(d1.contenido, schema, d1.entrada)).toThrow(/modificó/);

    const d2 = crearPaqueteDemo();
    d2.contenido.etapa_1.tiempo_minutos = 20;
    expect(() => validarContenido(d2.contenido, schema, d2.entrada)).toThrow(/Tiempos incoherentes/);

    const d3 = crearPaqueteDemo();
    d3.contenido.revision_docente!.solucionario.pop();
    expect(() => validarContenido(d3.contenido, schema, d3.entrada)).toThrow(/Faltan soluciones/);
  });
});
