'use client';

import katex from 'katex';
import { renderVisualToSvg, type BloqueVisual } from '@/lib/engine/figures/svg';
import type { BloqueActividad, BloqueContenido } from '@/lib/engine/types';

function letra(numero: number): string {
  let n = numero;
  let res = '';
  while (n > 0) {
    n -= 1;
    res = String.fromCharCode(97 + (n % 26)) + res;
    n = Math.floor(n / 26);
  }
  return res;
}

function MathDisplay({ latex }: { latex: string }) {
  let html = '';
  let fallback: string | null = null;
  try {
    html = katex.renderToString(latex, {
      displayMode: true,
      throwOnError: false,
      strict: false,
    });
  } catch {
    fallback = latex;
  }

  if (fallback) {
    return <code className="mono">{fallback}</code>;
  }
  return <div dangerouslySetInnerHTML={{ __html: html }} />;
}

function VisualFigure({ block }: { block: BloqueVisual }) {
  let svg = '';
  let errorMsg: string | null = null;
  try {
    svg = renderVisualToSvg(block).svg;
  } catch (err) {
    errorMsg = (err as Error).message;
  }

  if (errorMsg) {
    return (
      <div className="notice notice-warn">
        No se pudo renderizar la figura ({block.tipo}): {errorMsg}
      </div>
    );
  }

  return (
    <figure className="doc-figure">
      <div dangerouslySetInnerHTML={{ __html: svg }} />
      <figcaption>{block.pie}</figcaption>
    </figure>
  );
}

export function ContentBlock({ block }: { block: BloqueContenido }) {
  if (block.tipo === 'texto') {
    return (
      <>
        {block.texto
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter(Boolean)
          .map((line, i) => (
            <p key={i} className="doc-p">
              {line}
            </p>
          ))}
      </>
    );
  }

  if (block.tipo === 'ecuacion') {
    return (
      <div className="doc-equation">
        <MathDisplay latex={block.latex} />
        {block.explicacion && <p className="doc-equation-note">{block.explicacion}</p>}
      </div>
    );
  }

  if (block.tipo === 'tabla') {
    return (
      <div className="table-wrap">
        <table className="doc-table">
          <thead>
            <tr>
              {block.encabezados.map((h, i) => (
                <th key={i}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {block.filas.map((row, rIdx) => (
              <tr key={rIdx}>
                {row.map((cell, cIdx) => (
                  <td key={cIdx}>{cell}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  if (
    block.tipo === 'cuadricula' ||
    block.tipo === 'balanza' ||
    block.tipo === 'diagrama' ||
    block.tipo === 'grafico_cartesiano' ||
    block.tipo === 'figura_geometrica'
  ) {
    return <VisualFigure block={block} />;
  }

  return null;
}

export function ActivityBlocks({ bloques }: { bloques: BloqueActividad[] }) {
  let exerciseCounter = 0;
  let questionCounter = 0;

  return (
    <>
      {bloques.map((bloque, idx) => {
        if (bloque.tipo === 'serie_ejercicios') {
          return (
            <div key={idx} style={{ marginTop: 12 }}>
              <p className="doc-p">{bloque.consigna}</p>
              {bloque.apoyo_visual?.map((av, avIdx) => (
                <ContentBlock key={avIdx} block={av} />
              ))}
              {bloque.ejercicios.map((ej) => {
                exerciseCounter += 1;
                const label = `${letra(exerciseCounter)})`;
                return (
                  <div key={ej.id} className="doc-item">
                    <div className="doc-item-letter">
                      {label}{' '}
                      {ej.oa_principal && (
                        <span className="mono" style={{ fontWeight: 400, color: 'var(--ink-muted)', fontSize: 11.5 }}>
                          ({ej.oa_principal})
                        </span>
                      )}
                    </div>
                    {ej.contenido.map((sub, sIdx) => (
                      <ContentBlock key={sIdx} block={sub} />
                    ))}
                    {ej.lineas_respuesta > 0 && (
                      <div className="doc-response-lines" aria-hidden="true">
                        {Array.from({ length: ej.lineas_respuesta }).map((_, lIdx) => (
                          <div key={lIdx} className="doc-response-line" />
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          );
        }

        if (bloque.tipo === 'preguntas') {
          return (
            <div key={idx} style={{ marginTop: 12 }}>
              {bloque.introduccion && <p className="doc-p">{bloque.introduccion}</p>}
              {bloque.items.map((item) => {
                questionCounter += 1;
                const label = `${letra(questionCounter)})`;
                return (
                  <div key={item.id} className="doc-item">
                    <div className="doc-item-letter">{label}</div>
                    {item.contenido.map((sub, sIdx) => (
                      <ContentBlock key={sIdx} block={sub} />
                    ))}
                    {item.lineas_respuesta > 0 && (
                      <div className="doc-response-lines" aria-hidden="true">
                        {Array.from({ length: item.lineas_respuesta }).map((_, lIdx) => (
                          <div key={lIdx} className="doc-response-line" />
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          );
        }

        return <ContentBlock key={idx} block={bloque} />;
      })}
    </>
  );
}
