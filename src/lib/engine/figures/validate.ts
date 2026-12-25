/** Validación geométrica, de balanzas, gráficos cartesianos y diagramas (sin ejecutar código). */
import { interpretarFiguras } from '../opciones';
import {
  TIPOS_FIGURA,
  type BloqueBalanza,
  type BloqueDiagrama,
  type BloqueFiguraGeometrica,
  type BloqueGraficoCartesiano,
  type RectaGrafico,
} from '../types';

export const EPS_GEO = 1e-8;

function isFiniteNum(v: unknown, limit: number): v is number {
  return typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= limit;
}

function isNonEmptyText(v: unknown, maxLen: number): v is string {
  return typeof v === 'string' && Boolean(v.trim()) && v.length <= maxLen;
}

export function distancia(a: [number, number], b: [number, number]): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

function cruz(a: [number, number], b: [number, number], c: [number, number]): number {
  return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
}

function sobre(a: [number, number], b: [number, number], p: [number, number]): boolean {
  return (
    Math.abs(cruz(a, b, p)) < EPS_GEO &&
    Math.min(a[0], b[0]) - EPS_GEO <= p[0] &&
    p[0] <= Math.max(a[0], b[0]) + EPS_GEO &&
    Math.min(a[1], b[1]) - EPS_GEO <= p[1] &&
    p[1] <= Math.max(a[1], b[1]) + EPS_GEO
  );
}

function intersectan(
  a: [number, number],
  b: [number, number],
  c: [number, number],
  d: [number, number]
): boolean {
  const u = cruz(a, b, c);
  const v = cruz(a, b, d);
  const w = cruz(c, d, a);
  const z = cruz(c, d, b);
  return (
    (u * v < -EPS_GEO && w * z < -EPS_GEO) ||
    sobre(a, b, c) ||
    sobre(a, b, d) ||
    sobre(c, d, a) ||
    sobre(c, d, b)
  );
}

export function medidaAngulo(
  a: [number, number],
  v: [number, number],
  b: [number, number],
  sentido: 'horario' | 'antihorario'
): number {
  const inicio = (Math.atan2(a[1] - v[1], a[0] - v[0]) * 180) / Math.PI;
  const fin = (Math.atan2(b[1] - v[1], b[0] - v[0]) * 180) / Math.PI;
  const raw = sentido === 'antihorario' ? fin - inicio : inicio - fin;
  return ((raw % 360) + 360) % 360;
}

export function segmentoVisible(
  recta: RectaGrafico,
  x0: number,
  x1: number,
  y0: number,
  y1: number
): Array<[number, number]> {
  const { a, b, c } = recta;
  const puntos: Array<[number, number]> = [];
  if (b !== 0) {
    puntos.push([x0, (c - a * x0) / b], [x1, (c - a * x1) / b]);
  }
  if (a !== 0) {
    puntos.push([(c - b * y0) / a, y0], [(c - b * y1) / a, y1]);
  }
  const dentro: Array<[number, number]> = [];
  for (const [x, y] of puntos) {
    if (x0 - 1e-8 <= x && x <= x1 + 1e-8 && y0 - 1e-8 <= y && y <= y1 + 1e-8) {
      if (!dentro.some(([u, v]) => Math.hypot(x - u, y - v) < 1e-8)) {
        dentro.push([x, y]);
      }
    }
  }
  return dentro.slice(0, 2);
}

export function verificarBalanza(figura: BloqueBalanza): void {
  for (const lado of ['izquierda', 'derecha'] as const) {
    const piezas = figura[lado];
    if (!piezas || typeof piezas !== 'object') {
      throw new Error(`Balanza: falta el platillo ${lado}.`);
    }
    for (const campo of ['cajas', 'fichas'] as const) {
      const n = piezas[campo];
      if (!Number.isInteger(n) || n < 0 || n > 24) {
        throw new Error('La cantidad de piezas debe ser un entero de 0 a 24.');
      }
    }
    const total = piezas.cajas + piezas.fichas;
    if (total < 1 || total > 24) {
      throw new Error('Cada platillo admite entre 1 y 24 piezas.');
    }
  }
  const deltaCajas = figura.izquierda.cajas - figura.derecha.cajas;
  const deltaFichas = figura.derecha.fichas - figura.izquierda.fichas;
  if (deltaCajas === 0 && deltaFichas === 0) return;
  if (deltaCajas * deltaFichas <= 0) {
    throw new Error('Los platillos no pueden equilibrarse con una masa positiva por caja.');
  }
}

export function validarGeometria(
  f: BloqueFiguraGeometrica
): Record<string, [number, number]> {
  for (const [nombre, limite] of [
    ['titulo', 90],
    ['pie', 500],
    ['descripcion', 900],
    ['unidad', 20],
  ] as const) {
    if (!isNonEmptyText(f[nombre], limite)) {
      throw new Error(`Geometría: ${nombre} ausente o demasiado largo.`);
    }
  }

  const listBounds: Array<[keyof BloqueFiguraGeometrica, number, number]> = [
    ['puntos', 1, 30],
    ['poligonos', 0, 8],
    ['circulos', 0, 8],
    ['segmentos', 0, 30],
    ['angulos', 0, 12],
  ];
  for (const [nombre, min, max] of listBounds) {
    const arr = f[nombre];
    if (!Array.isArray(arr) || arr.length < min || arr.length > max) {
      throw new Error(`Geometría: cantidad inválida de ${nombre}.`);
    }
  }

  if (
    f.poligonos.length === 0 &&
    f.circulos.length === 0 &&
    f.segmentos.length === 0 &&
    f.angulos.length === 0
  ) {
    throw new Error('La figura debe contener algún elemento geométrico.');
  }

  const puntos: Record<string, [number, number]> = {};
  const checkEtiqueta = (t: unknown) => {
    if (t !== null && !isNonEmptyText(t, 20)) {
      throw new Error('Etiqueta geométrica inválida: usa null o hasta 20 caracteres.');
    }
  };

  for (const p of f.puntos) {
    if (!isNonEmptyText(p.id, 20) || p.id in puntos) {
      throw new Error('Identificadores de puntos inválidos o repetidos.');
    }
    if (!isFiniteNum(p.x, 1000) || !isFiniteNum(p.y, 1000)) {
      throw new Error('Las coordenadas deben ser finitas y estar entre -1000 y 1000.');
    }
    checkEtiqueta(p.etiqueta);
    puntos[p.id] = [p.x, p.y];
  }

  const getPunto = (id: unknown): [number, number] => {
    if (typeof id !== 'string' || !(id in puntos)) {
      throw new Error(`Punto inexistente: ${String(id)}.`);
    }
    return puntos[id];
  };

  for (const pol of f.poligonos) {
    const ids = pol.vertices;
    if (
      !Array.isArray(ids) ||
      ids.length < 3 ||
      ids.length > 20 ||
      ids.some((i) => typeof i !== 'string') ||
      new Set(ids).size !== ids.length
    ) {
      throw new Error('Polígono: se requieren 3 a 20 vértices distintos en orden.');
    }
    const ps = ids.map(getPunto);
    const n = ps.length;
    for (let i = 0; i < n; i++) {
      if (distancia(ps[i], ps[(i + 1) % n]) < EPS_GEO) {
        throw new Error('Polígono con lados de longitud cero.');
      }
    }
    let area2 = 0;
    for (let i = 0; i < n; i++) {
      const next = (i + 1) % n;
      area2 += ps[i][0] * ps[next][1] - ps[next][0] * ps[i][1];
    }
    if (Math.abs(area2) / 2 < EPS_GEO) {
      throw new Error('Polígono sin superficie.');
    }
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        if (j === i + 1 || (i === 0 && j === n - 1)) continue;
        if (intersectan(ps[i], ps[(i + 1) % n], ps[j], ps[(j + 1) % n])) {
          throw new Error(
            'Polígono con lados que se cruzan o se tocan fuera de los vértices consecutivos.'
          );
        }
      }
    }
    if (pol.relleno !== 'ninguno' && pol.relleno !== 'gris' && pol.relleno !== 'blanco') {
      throw new Error('Relleno desconocido.');
    }
  }

  for (const c of f.circulos) {
    getPunto(c.centro);
    if (!isFiniteNum(c.radio, 1000) || c.radio <= EPS_GEO) {
      throw new Error('Radio inválido.');
    }
    if (c.relleno !== 'ninguno' && c.relleno !== 'gris' && c.relleno !== 'blanco') {
      throw new Error('Relleno desconocido.');
    }
  }

  for (const s of f.segmentos) {
    const a = getPunto(s.inicio);
    const b = getPunto(s.fin);
    if (distancia(a, b) < EPS_GEO) {
      throw new Error('Segmento de longitud cero.');
    }
    if (s.estilo !== 'continuo' && s.estilo !== 'discontinuo') {
      throw new Error('Estilo de segmento desconocido.');
    }
    checkEtiqueta(s.etiqueta);
    if (typeof s.mostrar_longitud !== 'boolean') {
      throw new Error('mostrar_longitud debe ser booleano.');
    }
  }

  for (const ang of f.angulos) {
    const a = getPunto(ang.inicio);
    const v = getPunto(ang.vertice);
    const b = getPunto(ang.fin);
    if (Math.min(distancia(a, v), distancia(b, v)) < EPS_GEO) {
      throw new Error('Ángulo con un brazo de longitud cero.');
    }
    if (ang.sentido !== 'horario' && ang.sentido !== 'antihorario') {
      throw new Error('Sentido angular desconocido.');
    }
    if (medidaAngulo(a, v, b, ang.sentido) < EPS_GEO) {
      throw new Error('Ángulo nulo: revisa los puntos de sus brazos.');
    }
    checkEtiqueta(ang.etiqueta);
    if (typeof ang.mostrar_medida !== 'boolean') {
      throw new Error('mostrar_medida debe ser booleano.');
    }
  }

  return puntos;
}

export function validarFigura(figura: Record<string, unknown>): void {
  const tipo = figura.tipo;
  if (tipo === 'figura_geometrica') {
    validarGeometria(figura as unknown as BloqueFiguraGeometrica);
    return;
  }

  for (const [campo, limite] of [
    ['titulo', 90],
    ['pie', 500],
    ['descripcion', 900],
  ] as const) {
    if (!isNonEmptyText(figura[campo], limite)) {
      throw new Error(`Figura: ${campo} debe tener entre 1 y ${limite} caracteres.`);
    }
  }

  if (tipo === 'balanza') {
    verificarBalanza(figura as unknown as BloqueBalanza);
    return;
  }

  if (tipo === 'diagrama') {
    const d = figura as unknown as BloqueDiagrama;
    if (d.disposicion !== 'secuencia' && d.disposicion !== 'ciclo') {
      throw new Error('Disposición del diagrama desconocida.');
    }
    if (
      !Array.isArray(d.pasos) ||
      d.pasos.length < 2 ||
      d.pasos.length > 6 ||
      !d.pasos.every((p) => isNonEmptyText(p, 70))
    ) {
      throw new Error('El diagrama requiere entre 2 y 6 pasos de hasta 70 caracteres.');
    }
    return;
  }

  if (tipo !== 'grafico_cartesiano') {
    throw new Error('Tipo de figura desconocido.');
  }

  const g = figura as unknown as BloqueGraficoCartesiano;
  if (typeof g.mostrar_ecuaciones !== 'boolean') {
    throw new Error('mostrar_ecuaciones debe ser true o false.');
  }

  for (const nombre of ['eje_x', 'eje_y'] as const) {
    const eje = g[nombre];
    if (
      !eje ||
      !isFiniteNum(eje.minimo, 10000) ||
      !isFiniteNum(eje.maximo, 10000) ||
      !isFiniteNum(eje.paso, 10000)
    ) {
      throw new Error(`${nombre}: se requieren valores numéricos finitos entre -10000 y 10000.`);
    }
    if (!isNonEmptyText(eje.etiqueta, 45)) {
      throw new Error(`${nombre}: etiqueta ausente o demasiado larga.`);
    }
    const amplitud = eje.maximo - eje.minimo;
    if (amplitud <= 0 || eje.paso <= 0 || amplitud / eje.paso < 1 || amplitud / eje.paso > 30) {
      throw new Error(`${nombre}: rango creciente y entre 1 y 30 intervalos de escala.`);
    }
  }

  const { minimo: x0, maximo: x1 } = g.eje_x;
  const { minimo: y0, maximo: y1 } = g.eje_y;
  const rectas = g.rectas;
  const puntos = g.puntos;

  if (
    !Array.isArray(rectas) ||
    !Array.isArray(puntos) ||
    rectas.length > 4 ||
    puntos.length > 8 ||
    (rectas.length === 0 && puntos.length === 0)
  ) {
    throw new Error('El gráfico requiere 1 a 4 rectas o 1 a 8 puntos.');
  }

  const ids: Record<string, RectaGrafico> = {};
  for (const r of rectas) {
    if (!isNonEmptyText(r.id, 20) || r.id in ids) {
      throw new Error('Identificadores de rectas vacíos, largos o repetidos.');
    }
    if (
      !isFiniteNum(r.a, 10000) ||
      !isFiniteNum(r.b, 10000) ||
      !isFiniteNum(r.c, 10000) ||
      (r.a === 0 && r.b === 0)
    ) {
      throw new Error('Recta inválida: a y b no pueden ser ambos cero.');
    }
    if (segmentoVisible(r, x0, x1, y0, y1).length !== 2) {
      throw new Error(`La recta ${r.id} no tiene un tramo visible en el rango elegido.`);
    }
    ids[r.id] = r;
  }

  for (const p of puntos) {
    if (
      !isFiniteNum(p.x, 10000) ||
      !isFiniteNum(p.y, 10000) ||
      !isNonEmptyText(p.etiqueta, 35)
    ) {
      throw new Error('Punto sin coordenadas finitas o etiqueta válida.');
    }
    if (p.x < x0 || p.x > x1 || p.y < y0 || p.y > y1) {
      throw new Error(`Punto fuera del gráfico: ${p.etiqueta}.`);
    }
    const refs = p.rectas;
    if (
      !Array.isArray(refs) ||
      refs.length > 4 ||
      refs.some((r) => typeof r !== 'string') ||
      new Set(refs).size !== refs.length
    ) {
      throw new Error('Referencias de rectas inválidas en un punto.');
    }
    for (const nombre of refs) {
      if (!(nombre in ids)) {
        throw new Error(`Recta inexistente en un punto: ${nombre}.`);
      }
      const r = ids[nombre];
      const valor = r.a * p.x + r.b * p.y;
      const tol = 1e-8 * Math.max(1, Math.abs(r.a * p.x), Math.abs(r.b * p.y), Math.abs(r.c));
      if (Math.abs(valor - r.c) > tol) {
        throw new Error(`El punto ${p.etiqueta} no pertenece a ${nombre}.`);
      }
    }
    if (refs.length >= 2) {
      const rs = refs.map((k) => ids[k]);
      let hasUniqueIntersection = false;
      for (let i = 0; i < rs.length; i++) {
        for (let j = i + 1; j < rs.length; j++) {
          const u = rs[i];
          const v = rs[j];
          const det = u.a * v.b - v.a * u.b;
          const tol = 1e-10 * Math.max(1, Math.abs(u.a * v.b), Math.abs(v.a * u.b));
          if (Math.abs(det) > tol) {
            hasUniqueIntersection = true;
          }
        }
      }
      if (!hasUniqueIntersection) {
        throw new Error(
          'No se puede señalar una intersección única entre rectas coincidentes.'
        );
      }
    }
  }
}

const FIGURA_SET = new Set<string>(TIPOS_FIGURA);

export function validarFiguras(contenido: unknown, incluirFiguras: unknown): void {
  const habilitadas = interpretarFiguras(incluirFiguras);

  function visitar(nodo: unknown, ruta: string): void {
    if (Array.isArray(nodo)) {
      nodo.forEach((v, i) => visitar(v, `${ruta}[${i}]`));
      return;
    }
    if (nodo && typeof nodo === 'object') {
      const obj = nodo as Record<string, unknown>;
      if (typeof obj.tipo === 'string' && FIGURA_SET.has(obj.tipo)) {
        if (!habilitadas) {
          throw new Error(`${ruta}: hay una figura, pero incluir_figuras está desactivado.`);
        }
        try {
          validarFigura(obj);
        } catch (err) {
          throw new Error(`${ruta}: ${(err as Error).message}`);
        }
      }
      for (const [k, v] of Object.entries(obj)) {
        visitar(v, `${ruta}.${k}`);
      }
    }
  }

  visitar(contenido, 'contenido');
}
