import { describe, expect, it } from 'vitest';
import { renderFigureToPng } from '../figures/png';
import { renderVisualToSvg } from '../figures/svg';
import { validarFigura, validarFiguras } from '../figures/validate';
import type {
  BloqueBalanza,
  BloqueCuadricula,
  BloqueDiagrama,
  BloqueFiguraGeometrica,
  BloqueGraficoCartesiano,
} from '../types';

const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47]);

describe('figuras validation and rendering', () => {
  const cuadricula: BloqueCuadricula = {
    tipo: 'cuadricula',
    columnas: 4,
    filas: 3,
    celdas_sombreadas: 5,
    pie: 'Cinco de doce celdas.',
  };

  const balanza: BloqueBalanza = {
    tipo: 'balanza',
    titulo: 'Balanza equilibrada',
    izquierda: { cajas: 2, fichas: 1 },
    derecha: { cajas: 1, fichas: 5 },
    pie: 'Equivalencia lineal.',
    descripcion: 'Dos cajas y una ficha equivalen a una caja y cinco fichas.',
  };

  const diagrama: BloqueDiagrama = {
    tipo: 'diagrama',
    titulo: 'Ciclo de revisión',
    disposicion: 'ciclo',
    pasos: ['Planificar', 'Resolver', 'Verificar'],
    pie: 'Ciclo de trabajo.',
    descripcion: 'Tres pasos en ciclo.',
  };

  const grafico: BloqueGraficoCartesiano = {
    tipo: 'grafico_cartesiano',
    titulo: 'Sistema lineal',
    eje_x: { etiqueta: 'x', minimo: -2, maximo: 4, paso: 1 },
    eje_y: { etiqueta: 'y', minimo: -2, maximo: 6, paso: 1 },
    rectas: [
      { id: 'L1', a: 1, b: -1, c: 0 },
      { id: 'L2', a: 1, b: 1, c: 4 },
    ],
    puntos: [{ x: 2, y: 2, etiqueta: 'I(2, 2)', rectas: ['L1', 'L2'] }],
    pie: 'Intersección en (2, 2).',
    descripcion: 'Dos rectas que se intersecan.',
    mostrar_ecuaciones: true,
  };

  const geo: BloqueFiguraGeometrica = {
    tipo: 'figura_geometrica',
    titulo: 'Triángulo rectángulo',
    unidad: 'cm',
    puntos: [
      { id: 'A', x: 0, y: 0, etiqueta: 'A' },
      { id: 'B', x: 4, y: 0, etiqueta: 'B' },
      { id: 'C', x: 0, y: 3, etiqueta: 'C' },
    ],
    poligonos: [{ vertices: ['A', 'B', 'C'], relleno: 'gris' }],
    circulos: [],
    segmentos: [
      { inicio: 'B', fin: 'C', estilo: 'continuo', etiqueta: 'h', mostrar_longitud: true },
    ],
    angulos: [
      { inicio: 'B', vertice: 'A', fin: 'C', sentido: 'antihorario', etiqueta: null, mostrar_medida: true },
    ],
    pie: 'Triángulo 3-4-5.',
    descripcion: 'Triángulo rectángulo con hipotenusa de 5 cm.',
  };

  it('renders SVG and PNG for all 5 visual block types', () => {
    for (const block of [cuadricula, balanza, diagrama, grafico, geo]) {
      const { svg } = renderVisualToSvg(block);
      expect(svg).toContain('<svg');
      const { png, width, height } = renderFigureToPng(block);
      expect(width).toBeGreaterThan(0);
      expect(height).toBeGreaterThan(0);
      expect(png.subarray(0, 4).equals(PNG_MAGIC)).toBe(true);
    }
  });

  it('rejects invalid balance, self-intersecting polygon, bad point, and disabled figures', () => {
    expect(() =>
      validarFigura({ ...balanza, izquierda: { cajas: 2, fichas: 5 }, derecha: { cajas: 1, fichas: 1 } })
    ).toThrow(/equilibrarse/);

    expect(() =>
      validarFigura({
        ...geo,
        puntos: [
          { id: 'A', x: 0, y: 0, etiqueta: 'A' },
          { id: 'B', x: 3, y: 3, etiqueta: 'B' },
          { id: 'C', x: 2, y: 0, etiqueta: 'C' },
          { id: 'D', x: 0, y: 2, etiqueta: 'D' },
        ],
        poligonos: [{ vertices: ['A', 'B', 'C', 'D'], relleno: 'ninguno' }],
      })
    ).toThrow(/cruzan/);

    expect(() =>
      validarFigura({
        ...grafico,
        puntos: [{ x: 1, y: 3, etiqueta: 'Falso', rectas: ['L1'] }],
      })
    ).toThrow(/no pertenece/);

    expect(() => validarFiguras({ b: [balanza] }, false)).toThrow(/desactivado/);
  });
});
