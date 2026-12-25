/** Rasterización SVG -> PNG en el servidor usando @resvg/resvg-js y fuentes DejaVu empaquetadas. */
import fs from 'node:fs';
import path from 'node:path';
import { Resvg } from '@resvg/resvg-js';
import { getDataDir } from '../config';
import { renderVisualToSvg, type BloqueVisual } from './svg';

function getFontFiles(): string[] {
  const fontsDir = path.join(getDataDir(), 'fonts');
  const candidates = [
    path.join(fontsDir, 'DejaVuSans.ttf'),
    path.join(fontsDir, 'DejaVuSans-Bold.ttf'),
  ];
  return candidates.filter((p) => fs.existsSync(p));
}

export function renderFigureToPng(block: BloqueVisual): {
  png: Buffer;
  width: number;
  height: number;
} {
  const { svg, width, height } = renderVisualToSvg(block);
  const fontFiles = getFontFiles();
  const targetWidth = block.tipo === 'cuadricula' ? Math.max(width * 2, 120) : Math.max(width * 2, 1200);

  const resvg = new Resvg(svg, {
    fitTo: {
      mode: 'width',
      value: targetWidth,
    },
    background: '#FFFFFF',
    font: {
      fontFiles,
      loadSystemFonts: false,
      defaultFontFamily: 'DejaVu Sans',
    },
  });

  const rendered = resvg.render();
  return {
    png: Buffer.from(rendered.asPng()),
    width: rendered.width,
    height: rendered.height,
  };
}
