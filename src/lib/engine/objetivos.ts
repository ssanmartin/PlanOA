/** Normalización de pares de columnas OA, sin inferencias del modelo. */
import type { ObjetivoEntrada } from './types';

export const PATRON_COLUMNA_OA = /^oa_(?:texto|codigo)_(?:[2-9]|[1-9][0-9]+)$/;

export function extraerObjetivos(
  fila: Record<string, unknown>,
  permitirSinTexto = false
): ObjetivoEntrada[] {
  const indices = new Set<number>([1]);
  for (const campo of Object.keys(fila)) {
    if (PATRON_COLUMNA_OA.test(campo)) {
      const idx = Number.parseInt(campo.slice(campo.lastIndexOf('_') + 1), 10);
      if (Number.isFinite(idx)) indices.add(idx);
    }
  }

  const objetivos: ObjetivoEntrada[] = [];
  const codigos = new Set<string>();

  for (const numero of Array.from(indices).sort((a, b) => a - b)) {
    const sufijo = numero === 1 ? '' : `_${numero}`;
    const rawTexto = fila[`oa_texto${sufijo}`];
    const rawCodigo = fila[`oa_codigo${sufijo}`];
    const texto = typeof rawTexto === 'string' ? rawTexto.trim() : '';
    const codigo = typeof rawCodigo === 'string' && rawCodigo.trim() ? rawCodigo.trim() : null;

    if (!texto && !(permitirSinTexto && codigo)) {
      if (numero === 1 || codigo) {
        if (permitirSinTexto) {
          throw new Error(
            `Falta oa_codigo${sufijo} u oa_texto${sufijo}: indica el objetivo que quieres trabajar.`
          );
        }
        throw new Error(
          `Falta oa_texto${sufijo}: cada código necesita el texto íntegro de su OA.`
        );
      }
      continue;
    }

    if (codigo) {
      if (codigo.includes('|')) {
        throw new Error(
          'Usa un código por objetivo; distribuye los OA en columnas numeradas.'
        );
      }
      const clave = codigo.toLocaleLowerCase('es-CL').split(/\s+/).filter(Boolean).join(' ');
      if (codigos.has(clave)) {
        throw new Error(`Código OA duplicado en la ruta: ${codigo}`);
      }
      codigos.add(clave);
    }

    objetivos.push({ id: `oa_${numero}`, codigo, texto });
  }

  return objetivos;
}
