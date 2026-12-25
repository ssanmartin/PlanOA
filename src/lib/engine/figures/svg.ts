/** Generadores SVG puros y deterministas para las 5 representaciones visuales de PlanOA. */
import type {
  BloqueBalanza,
  BloqueCuadricula,
  BloqueDiagrama,
  BloqueFiguraGeometrica,
  BloqueGraficoCartesiano,
  RectaGrafico,
} from '../types';
import { distancia, medidaAngulo, segmentoVisible, validarFigura, validarGeometria } from './validate';

export type BloqueVisual =
  | BloqueCuadricula
  | BloqueBalanza
  | BloqueDiagrama
  | BloqueGraficoCartesiano
  | BloqueFiguraGeometrica;

const FONT_FAMILY = 'DejaVu Sans, Arial, sans-serif';

function esc(value: string | number): string {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function wrapText(text: string, maxChars: number): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [''];
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    if (!current) {
      current = word;
    } else if (current.length + 1 + word.length <= maxChars) {
      current += ` ${word}`;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function formatNumberEs(v: number): string {
  const cleaned = Math.abs(v) < 1e-10 ? 0 : v;
  const formatted = Number(cleaned.toPrecision(6)).toString();
  return formatted.replace('.', ',');
}

function formatGeoValue(v: number): string {
  const numStr = Number(v.toPrecision(6)).toString();
  const parsed = Number.parseFloat(numStr);
  const approx =
    Math.abs(parsed - v) > Math.max(1e-10, 1e-10 * Math.max(Math.abs(parsed), Math.abs(v)));
  return (approx ? '≈ ' : '') + numStr.replace('.', ',');
}

function formatEcuacion(r: RectaGrafico): string {
  const partes: string[] = [];
  for (const [coef, variable] of [
    [r.a, 'x'],
    [r.b, 'y'],
  ] as const) {
    if (coef === 0) continue;
    const absCoef = Math.abs(coef);
    const termino = (absCoef === 1 ? '' : formatNumberEs(absCoef)) + variable;
    const sign = coef < 0 ? '− ' : partes.length > 0 ? '+ ' : '';
    partes.push(sign + termino);
  }
  return `${partes.join(' ')} = ${formatNumberEs(r.c)}`;
}

export function renderCuadriculaSvg(b: BloqueCuadricula): {
  svg: string;
  width: number;
  height: number;
} {
  const cols = b.columnas;
  const rows = b.filas;
  if (b.celdas_sombreadas > cols * rows) {
    throw new Error('Cuadrícula con más celdas sombreadas que celdas existentes.');
  }
  const step = 36;
  const pad = 6;
  const width = cols * step + pad * 2;
  const height = rows * step + pad * 2;
  const rects: string[] = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const idx = y * cols + x;
      const fill = idx < b.celdas_sombreadas ? '#ACCBDD' : '#FFFFFF';
      rects.push(
        `<rect x="${pad + x * step}" y="${pad + y * step}" width="${step}" height="${step}" fill="${fill}" stroke="#555555" stroke-width="1"/>`
      );
    }
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" style="background:#ffffff">
  <rect width="${width}" height="${height}" fill="#FFFFFF"/>
  ${rects.join('\n  ')}
</svg>`;
  return { svg, width, height };
}

export function renderBalanzaSvg(figura: BloqueBalanza): {
  svg: string;
  width: number;
  height: number;
} {
  validarFigura(figura as unknown as Record<string, unknown>);
  const W = 760;
  const H = 370;
  const titleLines = wrapText(figura.titulo, 58);

  // World coord mapping: x in [-6, 6], y in [-1, 4.1]
  const scale = 56;
  const ox = W / 2;
  const oy = H - 55;
  const sx = (x: number) => ox + x * scale;
  const sy = (y: number) => oy - y * scale;

  const parts: string[] = [];
  // Title
  titleLines.forEach((line, idx) => {
    parts.push(
      `<text x="${W / 2}" y="${32 + idx * 20}" text-anchor="middle" font-family="${FONT_FAMILY}" font-size="16" font-weight="bold" fill="#111111">${esc(line)}</text>`
    );
  });

  // Fulcrum triangle
  const f1 = `${sx(-0.65)},${sy(-0.5)}`;
  const f2 = `${sx(0)},${sy(0.7)}`;
  const f3 = `${sx(0.65)},${sy(-0.5)}`;
  parts.push(`<polygon points="${f1} ${f2} ${f3}" fill="#666666" stroke="#333333" stroke-width="1.5"/>`);
  // Main base line under fulcrum
  parts.push(
    `<line x1="${sx(-1.1)}" y1="${sy(-0.5)}" x2="${sx(1.1)}" y2="${sy(-0.5)}" stroke="#333333" stroke-width="3" stroke-linecap="round"/>`
  );
  // Beam
  parts.push(
    `<line x1="${sx(-3)}" y1="${sy(0.7)}" x2="${sx(3)}" y2="${sy(0.7)}" stroke="#111111" stroke-width="4" stroke-linecap="round"/>`
  );

  for (const [centro, lado] of [
    [-3, 'izquierda'],
    [3, 'derecha'],
  ] as const) {
    parts.push(
      `<line x1="${sx(centro)}" y1="${sy(0.7)}" x2="${sx(centro)}" y2="${sy(1.0)}" stroke="#111111" stroke-width="3"/>`
    );
    parts.push(
      `<line x1="${sx(centro - 2.35)}" y1="${sy(1.0)}" x2="${sx(centro + 2.35)}" y2="${sy(1.0)}" stroke="#111111" stroke-width="4" stroke-linecap="round"/>`
    );
    const cajas = figura[lado].cajas;
    const total = cajas + figura[lado].fichas;
    for (let i = 0; i < total; i++) {
      const fila = Math.floor(i / 8);
      const col = i % 8;
      const ancho = Math.min(8, total - 8 * fila);
      const wx = centro + (col - (ancho - 1) / 2) * 0.57;
      const wy = 1.28 + fila * 0.53;
      const cx = sx(wx);
      const cy = sy(wy);
      if (i < cajas) {
        const s = 0.46 * scale;
        parts.push(
          `<rect x="${cx - s / 2}" y="${cy - s / 2}" width="${s}" height="${s}" fill="#FFFFFF" stroke="#111111" stroke-width="1.6"/>`
        );
        parts.push(
          `<text x="${cx}" y="${cy + 5}" text-anchor="middle" font-family="${FONT_FAMILY}" font-size="13" font-weight="bold" fill="#111111">x</text>`
        );
      } else {
        const r = 0.23 * scale;
        parts.push(
          `<circle cx="${cx}" cy="${cy}" r="${r}" fill="#F3F6F8" stroke="#111111" stroke-width="1.6"/>`
        );
        parts.push(
          `<text x="${cx}" y="${cy + 5}" text-anchor="middle" font-family="${FONT_FAMILY}" font-size="12" fill="#111111">1</text>`
        );
      }
    }
    const label = lado === 'izquierda' ? 'Platillo izquierdo' : 'Platillo derecho';
    parts.push(
      `<text x="${sx(centro)}" y="${sy(0.2)}" text-anchor="middle" font-family="${FONT_FAMILY}" font-size="11.5" fill="#444444">${label}</text>`
    );
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
  <rect width="${W}" height="${H}" fill="#FFFFFF"/>
  ${parts.join('\n  ')}
</svg>`;
  return { svg, width: W, height: H };
}

export function renderDiagramaSvg(figura: BloqueDiagrama): {
  svg: string;
  width: number;
  height: number;
} {
  validarFigura(figura as unknown as Record<string, unknown>);
  const W = 760;
  const pasos = figura.pasos;
  const n = pasos.length;
  const ciclo = figura.disposicion === 'ciclo';
  const titleLines = wrapText(figura.titulo, 58);
  const titleOffset = 28 + titleLines.length * 20;
  const H = ciclo ? 500 : Math.max(260, titleOffset + n * 86 + 24);

  const parts: string[] = [];
  parts.push(`<defs>
    <marker id="arrowHead" markerWidth="10" markerHeight="8" refX="8" refY="4" orient="auto">
      <polygon points="0,0 10,4 0,8" fill="#111111"/>
    </marker>
  </defs>`);

  titleLines.forEach((line, idx) => {
    parts.push(
      `<text x="${W / 2}" y="${32 + idx * 20}" text-anchor="middle" font-family="${FONT_FAMILY}" font-size="16" font-weight="bold" fill="#111111">${esc(line)}</text>`
    );
  });

  if (ciclo) {
    const cx = W / 2;
    const cy = titleOffset + (H - titleOffset) / 2;
    const radius = 152;
    const boxW = 166;
    const boxH = 66;
    const positions = pasos.map((_, i) => {
      const angle = Math.PI / 2 - (2 * Math.PI * i) / n;
      return {
        x: cx + radius * Math.cos(angle),
        y: cy - radius * Math.sin(angle),
      };
    });

    // Curved arrows between boxes
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const p1 = positions[i];
      const p2 = positions[j];
      const dx = p2.x - p1.x;
      const dy = p2.y - p1.y;
      const len = Math.hypot(dx, dy) || 1;
      const ux = dx / len;
      const uy = dy / len;
      // Offset outwards slightly for cycle clarity
      const startX = p1.x + ux * 54;
      const startY = p1.y + uy * 36;
      const endX = p2.x - ux * 58;
      const endY = p2.y - uy * 38;
      const midX = (startX + endX) / 2 + uy * 24;
      const midY = (startY + endY) / 2 - ux * 24;
      parts.push(
        `<path d="M ${startX.toFixed(1)} ${startY.toFixed(1)} Q ${midX.toFixed(1)} ${midY.toFixed(1)} ${endX.toFixed(1)} ${endY.toFixed(1)}" fill="none" stroke="#111111" stroke-width="1.6" marker-end="url(#arrowHead)"/>`
      );
    }

    // Boxes
    pasos.forEach((paso, i) => {
      const { x, y } = positions[i];
      const lines = wrapText(paso, 21);
      const h = Math.max(boxH, lines.length * 16 + 22);
      parts.push(
        `<rect x="${(x - boxW / 2).toFixed(1)}" y="${(y - h / 2).toFixed(1)}" width="${boxW}" height="${h}" rx="10" fill="#FFFFFF" stroke="#111111" stroke-width="1.5"/>`
      );
      const startY = y - ((lines.length - 1) * 16) / 2 + 5;
      lines.forEach((line, li) => {
        parts.push(
          `<text x="${x.toFixed(1)}" y="${(startY + li * 16).toFixed(1)}" text-anchor="middle" font-family="${FONT_FAMILY}" font-size="12.5" fill="#111111">${esc(line)}</text>`
        );
      });
    });
  } else {
    const boxW = 460;
    const stepH = 82;
    const startTop = titleOffset + 18;
    const centers = pasos.map((_, i) => startTop + i * stepH + 28);

    pasos.forEach((paso, i) => {
      const y = centers[i];
      const lines = wrapText(paso, 48);
      const h = Math.max(48, lines.length * 16 + 20);
      parts.push(
        `<rect x="${W / 2 - boxW / 2}" y="${y - h / 2}" width="${boxW}" height="${h}" rx="9" fill="#FFFFFF" stroke="#111111" stroke-width="1.5"/>`
      );
      const textStart = y - ((lines.length - 1) * 16) / 2 + 5;
      lines.forEach((line, li) => {
        parts.push(
          `<text x="${W / 2}" y="${textStart + li * 16}" text-anchor="middle" font-family="${FONT_FAMILY}" font-size="13" fill="#111111">${esc(line)}</text>`
        );
      });
      if (i < n - 1) {
        const nextY = centers[i + 1];
        const nextLines = wrapText(pasos[i + 1], 48);
        const nextH = Math.max(48, nextLines.length * 16 + 20);
        parts.push(
          `<line x1="${W / 2}" y1="${y + h / 2 + 2}" x2="${W / 2}" y2="${nextY - nextH / 2 - 4}" stroke="#111111" stroke-width="1.6" marker-end="url(#arrowHead)"/>`
        );
      }
    });
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
  <rect width="${W}" height="${H}" fill="#FFFFFF"/>
  ${parts.join('\n  ')}
</svg>`;
  return { svg, width: W, height: H };
}

export function renderGraficoCartesianoSvg(figura: BloqueGraficoCartesiano): {
  svg: string;
  width: number;
  height: number;
} {
  validarFigura(figura as unknown as Record<string, unknown>);
  const W = 720;
  const legendRows = figura.rectas.length > 0 ? Math.ceil(figura.rectas.length / 2) : 0;
  const titleLines = wrapText(figura.titulo, 56);
  const plotSize = 420;
  const plotLeft = 175;
  const plotTop = 36 + titleLines.length * 20 + 18;
  const H = plotTop + plotSize + 68 + legendRows * 24;

  const ex = figura.eje_x;
  const ey = figura.eje_y;
  const x0 = ex.minimo;
  const x1 = ex.maximo;
  const y0 = ey.minimo;
  const y1 = ey.maximo;

  const sx = (x: number) => plotLeft + ((x - x0) / (x1 - x0)) * plotSize;
  const sy = (y: number) => plotTop + plotSize - ((y - y0) / (y1 - y0)) * plotSize;

  const parts: string[] = [];
  parts.push(`<defs>
    <clipPath id="plotClip">
      <rect x="${plotLeft}" y="${plotTop}" width="${plotSize}" height="${plotSize}"/>
    </clipPath>
  </defs>`);

  // Title
  titleLines.forEach((line, idx) => {
    parts.push(
      `<text x="${W / 2}" y="${30 + idx * 20}" text-anchor="middle" font-family="${FONT_FAMILY}" font-size="16" font-weight="bold" fill="#111111">${esc(line)}</text>`
    );
  });

  // Grid lines & ticks
  const nx = Math.floor((x1 - x0) / ex.paso + 1e-9);
  for (let k = 0; k <= nx; k++) {
    const val = x0 + k * ex.paso;
    const px = sx(val);
    parts.push(
      `<line x1="${px.toFixed(2)}" y1="${plotTop}" x2="${px.toFixed(2)}" y2="${plotTop + plotSize}" stroke="#D8DCE0" stroke-width="1"/>`
    );
    parts.push(
      `<line x1="${px.toFixed(2)}" y1="${plotTop + plotSize}" x2="${px.toFixed(2)}" y2="${plotTop + plotSize + 5}" stroke="#111111" stroke-width="1"/>`
    );
    if (nx <= 14 || k % 2 === 0 || k === nx) {
      parts.push(
        `<text x="${px.toFixed(2)}" y="${plotTop + plotSize + 19}" text-anchor="middle" font-family="${FONT_FAMILY}" font-size="10.5" fill="#222222">${esc(formatNumberEs(val))}</text>`
      );
    }
  }

  const ny = Math.floor((y1 - y0) / ey.paso + 1e-9);
  for (let k = 0; k <= ny; k++) {
    const val = y0 + k * ey.paso;
    const py = sy(val);
    parts.push(
      `<line x1="${plotLeft}" y1="${py.toFixed(2)}" x2="${plotLeft + plotSize}" y2="${py.toFixed(2)}" stroke="#D8DCE0" stroke-width="1"/>`
    );
    parts.push(
      `<line x1="${plotLeft - 5}" y1="${py.toFixed(2)}" x2="${plotLeft}" y2="${py.toFixed(2)}" stroke="#111111" stroke-width="1"/>`
    );
    if (ny <= 14 || k % 2 === 0 || k === ny) {
      parts.push(
        `<text x="${plotLeft - 9}" y="${(py + 3.5).toFixed(2)}" text-anchor="end" font-family="${FONT_FAMILY}" font-size="10.5" fill="#222222">${esc(formatNumberEs(val))}</text>`
      );
    }
  }

  // Zero axes
  if (x0 <= 0 && 0 <= x1) {
    parts.push(
      `<line x1="${sx(0).toFixed(2)}" y1="${plotTop}" x2="${sx(0).toFixed(2)}" y2="${plotTop + plotSize}" stroke="#444444" stroke-width="1.3"/>`
    );
  }
  if (y0 <= 0 && 0 <= y1) {
    parts.push(
      `<line x1="${plotLeft}" y1="${sy(0).toFixed(2)}" x2="${plotLeft + plotSize}" y2="${sy(0).toFixed(2)}" stroke="#444444" stroke-width="1.3"/>`
    );
  }

  // Plot frame
  parts.push(
    `<rect x="${plotLeft}" y="${plotTop}" width="${plotSize}" height="${plotSize}" fill="none" stroke="#111111" stroke-width="1.3"/>`
  );

  // Axis labels
  parts.push(
    `<text x="${plotLeft + plotSize / 2}" y="${plotTop + plotSize + 44}" text-anchor="middle" font-family="${FONT_FAMILY}" font-size="12.5" font-weight="bold" fill="#111111">${esc(ex.etiqueta)}</text>`
  );
  parts.push(
    `<text x="${plotLeft - 56}" y="${plotTop + plotSize / 2}" text-anchor="middle" font-family="${FONT_FAMILY}" font-size="12.5" font-weight="bold" fill="#111111" transform="rotate(-90 ${plotLeft - 56} ${plotTop + plotSize / 2})">${esc(ey.etiqueta)}</text>`
  );

  // Lines
  const dashPatterns = ['', '9,5', '9,4,2,4', '2,4'];
  parts.push('<g clip-path="url(#plotClip)">');
  figura.rectas.forEach((r, idx) => {
    const seg = segmentoVisible(r, x0, x1, y0, y1);
    if (seg.length === 2) {
      const dash = dashPatterns[idx % dashPatterns.length];
      parts.push(
        `<line x1="${sx(seg[0][0]).toFixed(2)}" y1="${sy(seg[0][1]).toFixed(2)}" x2="${sx(seg[1][0]).toFixed(2)}" y2="${sy(seg[1][1]).toFixed(2)}" stroke="#111111" stroke-width="2.2" ${dash ? `stroke-dasharray="${dash}"` : ''}/>`
      );
    }
  });
  parts.push('</g>');

  // Points and labels
  for (const p of figura.puntos) {
    const px = sx(p.x);
    const py = sy(p.y);
    const right = p.x > (x0 + x1) / 2;
    const top = p.y > (y0 + y1) / 2;
    parts.push(`<circle cx="${px.toFixed(2)}" cy="${py.toFixed(2)}" r="4.8" fill="#111111"/>`);
    const lines = wrapText(p.etiqueta, 20);
    const anchor = right ? 'end' : 'start';
    const tx = px + (right ? -9 : 9);
    const ty = py + (top ? 16 : -10 - (lines.length - 1) * 14);
    const estW = Math.max(...lines.map((l) => l.length)) * 6.8 + 8;
    const estH = lines.length * 14 + 4;
    const rx = right ? tx - estW + 4 : tx - 4;
    parts.push(
      `<rect x="${rx.toFixed(1)}" y="${(ty - 12).toFixed(1)}" width="${estW.toFixed(1)}" height="${estH}" fill="#FFFFFF" fill-opacity="0.88" rx="2"/>`
    );
    lines.forEach((line, li) => {
      parts.push(
        `<text x="${tx.toFixed(1)}" y="${(ty + li * 14).toFixed(1)}" text-anchor="${anchor}" font-family="${FONT_FAMILY}" font-size="11.5" fill="#111111">${esc(line)}</text>`
      );
    });
  }

  // Legend
  if (figura.rectas.length > 0) {
    const legendTop = plotTop + plotSize + 68;
    figura.rectas.forEach((r, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const lx = col === 0 ? 115 : 385;
      const ly = legendTop + row * 24;
      const dash = dashPatterns[idx % dashPatterns.length];
      const etiqueta = r.id + (figura.mostrar_ecuaciones ? `: ${formatEcuacion(r)}` : '');
      parts.push(
        `<line x1="${lx}" y1="${ly - 4}" x2="${lx + 34}" y2="${ly - 4}" stroke="#111111" stroke-width="2.2" ${dash ? `stroke-dasharray="${dash}"` : ''}/>`
      );
      parts.push(
        `<text x="${lx + 42}" y="${ly}" font-family="${FONT_FAMILY}" font-size="11.5" fill="#111111">${esc(etiqueta)}</text>`
      );
    });
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
  <rect width="${W}" height="${H}" fill="#FFFFFF"/>
  ${parts.join('\n  ')}
</svg>`;
  return { svg, width: W, height: H };
}

export function renderFiguraGeometricaSvg(f: BloqueFiguraGeometrica): {
  svg: string;
  width: number;
  height: number;
} {
  const puntos = validarGeometria(f);
  const W = 740;
  const H = 520;
  const titleLines = wrapText(f.titulo, 58);
  const topPad = 32 + titleLines.length * 20 + 20;
  const sidePad = 56;
  const botPad = 40;

  const xs = Object.values(puntos).map((p) => p[0]);
  const ys = Object.values(puntos).map((p) => p[1]);
  for (const c of f.circulos) {
    const [x, y] = puntos[c.centro];
    xs.push(x - c.radio, x + c.radio);
    ys.push(y - c.radio, y + c.radio);
  }

  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const spanX = Math.max(maxX - minX, 0.1);
  const spanY = Math.max(maxY - minY, 0.1);
  const escala = Math.max(spanX, spanY, 0.1);
  const cxW = (minX + maxX) / 2;
  const cyW = (minY + maxY) / 2;

  const margen = escala * 0.17;
  const worldW = spanX + 2 * margen;
  const worldH = spanY + 2 * margen;
  const availW = W - sidePad * 2;
  const availH = H - topPad - botPad;
  const pxPerUnit = Math.min(availW / worldW, availH / worldH);

  const midPxX = W / 2;
  const midPxY = topPad + availH / 2;
  const sx = (x: number) => midPxX + (x - cxW) * pxPerUnit;
  const sy = (y: number) => midPxY - (y - cyW) * pxPerUnit;

  const fillMap = { ninguno: 'none', gris: '#E0E0E0', blanco: '#FFFFFF' };
  const parts: string[] = [];

  titleLines.forEach((line, idx) => {
    parts.push(
      `<text x="${W / 2}" y="${30 + idx * 20}" text-anchor="middle" font-family="${FONT_FAMILY}" font-size="16" font-weight="bold" fill="#111111">${esc(line)}</text>`
    );
  });

  // Polygons
  for (const pol of f.poligonos) {
    const ptsAttr = pol.vertices
      .map((id) => `${sx(puntos[id][0]).toFixed(2)},${sy(puntos[id][1]).toFixed(2)}`)
      .join(' ');
    parts.push(
      `<polygon points="${ptsAttr}" fill="${fillMap[pol.relleno]}" stroke="#111111" stroke-width="1.9" stroke-linejoin="round"/>`
    );
  }

  // Circles
  for (const c of f.circulos) {
    const [x, y] = puntos[c.centro];
    parts.push(
      `<circle cx="${sx(x).toFixed(2)}" cy="${sy(y).toFixed(2)}" r="${(c.radio * pxPerUnit).toFixed(2)}" fill="${fillMap[c.relleno]}" stroke="#111111" stroke-width="1.9"/>`
    );
  }

  const rotulos: Array<{ x: number; y: number; texto: string; dx: number; dy: number }> = [];

  // Segments
  for (const s of f.segmentos) {
    const a = puntos[s.inicio];
    const b = puntos[s.fin];
    const dash = s.estilo === 'discontinuo' ? 'stroke-dasharray="7,5"' : '';
    parts.push(
      `<line x1="${sx(a[0]).toFixed(2)}" y1="${sy(a[1]).toFixed(2)}" x2="${sx(b[0]).toFixed(2)}" y2="${sy(b[1]).toFixed(2)}" stroke="#111111" stroke-width="1.6" ${dash}/>`
    );
    let texto = s.etiqueta ?? '';
    if (s.mostrar_longitud) {
      const val = `${formatGeoValue(distancia(a, b))} ${f.unidad}`;
      texto = texto ? `${texto} = ${val}` : val;
    }
    if (texto) {
      const mx = (a[0] + b[0]) / 2;
      const my = (a[1] + b[1]) / 2;
      const dx = b[0] - a[0];
      const dy = b[1] - a[1];
      const len = distancia(a, b);
      let nx = -dy / len;
      let ny = dx / len;
      if (nx * (mx - cxW) + ny * (my - cyW) < 0) {
        nx = -nx;
        ny = -ny;
      }
      // Screen y is inverted
      rotulos.push({ x: sx(mx), y: sy(my), texto, dx: nx * 18, dy: -ny * 18 });
    }
  }

  // Angles
  for (const ang of f.angulos) {
    const p = puntos[ang.inicio];
    const v = puntos[ang.vertice];
    const q = puntos[ang.fin];
    parts.push(
      `<polyline points="${sx(p[0]).toFixed(2)},${sy(p[1]).toFixed(2)} ${sx(v[0]).toFixed(2)},${sy(v[1]).toFixed(2)} ${sx(q[0]).toFixed(2)},${sy(q[1]).toFixed(2)}" fill="none" stroke="#111111" stroke-width="1.2"/>`
    );
    const grados = medidaAngulo(p, v, q, ang.sentido);
    const radioWorld = Math.min(escala * 0.08, Math.min(distancia(p, v), distancia(q, v)) * 0.25);
    const tDeg = (Math.atan2(p[1] - v[1], p[0] - v[0]) * 180) / Math.PI;
    const signo = ang.sentido === 'antihorario' ? 1 : -1;

    if (Math.abs(grados - 90) < 1e-6) {
      const d1 = distancia(p, v);
      const d2 = distancia(q, v);
      const ux = (p[0] - v[0]) / d1;
      const uy = (p[1] - v[1]) / d1;
      const wx = (q[0] - v[0]) / d2;
      const wy = (q[1] - v[1]) / d2;
      const r = radioWorld * 0.65;
      const c1 = `${sx(v[0] + r * ux).toFixed(2)},${sy(v[1] + r * uy).toFixed(2)}`;
      const c2 = `${sx(v[0] + r * (ux + wx)).toFixed(2)},${sy(v[1] + r * (uy + wy)).toFixed(2)}`;
      const c3 = `${sx(v[0] + r * wx).toFixed(2)},${sy(v[1] + r * wy).toFixed(2)}`;
      parts.push(`<polyline points="${c1} ${c2} ${c3}" fill="none" stroke="#111111" stroke-width="1.2"/>`);
    } else {
      const startRad = (tDeg * Math.PI) / 180;
      const endRad = ((tDeg + signo * grados) * Math.PI) / 180;
      const rPx = radioWorld * pxPerUnit;
      const x1 = sx(v[0] + radioWorld * Math.cos(startRad));
      const y1 = sy(v[1] + radioWorld * Math.sin(startRad));
      const x2 = sx(v[0] + radioWorld * Math.cos(endRad));
      const y2 = sy(v[1] + radioWorld * Math.sin(endRad));
      const largeArc = grados > 180 ? 1 : 0;
      // Since screen Y is flipped: math CCW (signo=1) is SVG sweep=0
      const sweep = signo === 1 ? 0 : 1;
      parts.push(
        `<path d="M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${rPx.toFixed(2)} ${rPx.toFixed(2)} 0 ${largeArc} ${sweep} ${x2.toFixed(2)} ${y2.toFixed(2)}" fill="none" stroke="#111111" stroke-width="1.2"/>`
      );
    }

    let texto = ang.etiqueta ?? '';
    if (ang.mostrar_medida) {
      const val = `${formatGeoValue(grados)}°`;
      texto = texto ? `${texto} = ${val}` : val;
    }
    if (texto) {
      const bisRad = ((tDeg + (signo * grados) / 2) * Math.PI) / 180;
      const lx = v[0] + radioWorld * 1.85 * Math.cos(bisRad);
      const ly = v[1] + radioWorld * 1.85 * Math.sin(bisRad);
      rotulos.push({ x: sx(lx), y: sy(ly), texto, dx: 0, dy: 0 });
    }
  }

  // Vertex dots & labels
  for (const p of f.puntos) {
    if (p.etiqueta !== null) {
      const [x, y] = puntos[p.id];
      const px = sx(x);
      const py = sy(y);
      parts.push(`<circle cx="${px.toFixed(2)}" cy="${py.toFixed(2)}" r="3.2" fill="#111111"/>`);
      rotulos.push({
        x: px,
        y: py,
        texto: p.etiqueta,
        dx: x >= cxW ? 12 : -12,
        dy: y >= cyW ? -12 : 14,
      });
    }
  }

  // Labels on top with white halo background
  for (const lbl of rotulos) {
    const tx = lbl.x + lbl.dx;
    const ty = lbl.y + lbl.dy;
    const estW = lbl.texto.length * 7.2 + 8;
    parts.push(
      `<rect x="${(tx - estW / 2).toFixed(1)}" y="${(ty - 11).toFixed(1)}" width="${estW.toFixed(1)}" height="18" fill="#FFFFFF" fill-opacity="0.92" rx="2"/>`
    );
    parts.push(
      `<text x="${tx.toFixed(1)}" y="${(ty + 2.5).toFixed(1)}" text-anchor="middle" font-family="${FONT_FAMILY}" font-size="12" fill="#111111">${esc(lbl.texto)}</text>`
    );
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
  <rect width="${W}" height="${H}" fill="#FFFFFF"/>
  ${parts.join('\n  ')}
</svg>`;
  return { svg, width: W, height: H };
}

export function renderVisualToSvg(block: BloqueVisual): {
  svg: string;
  width: number;
  height: number;
} {
  switch (block.tipo) {
    case 'cuadricula':
      return renderCuadriculaSvg(block);
    case 'balanza':
      return renderBalanzaSvg(block);
    case 'diagrama':
      return renderDiagramaSvg(block);
    case 'grafico_cartesiano':
      return renderGraficoCartesianoSvg(block);
    case 'figura_geometrica':
      return renderFiguraGeometricaSvg(block);
  }
}
