/** Exportador Word (.docx) fiel a src/word.py y generar_word.py con ecuaciones OMML nativas y figuras PNG. */
import crypto from 'node:crypto';
import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  HeadingLevel,
  ImageRun,
  Packer,
  PageNumber,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  VerticalAlign,
  WidthType,
  type FileChild,
  type ParagraphChild,
} from 'docx';
import { renderFigureToPng } from '../figures/png';
import { validarFiguras } from '../figures/validate';
import { extraerObjetivos } from '../objetivos';
import {
  ETAPAS,
  TIPOS_FIGURA,
  type BloqueActividad,
  type BloqueContenido,
  type ContenidoRuta,
  type ObjetivoEntrada,
  type PaqueteRuta,
} from '../types';
import { createOmmlParagraphChild } from './omml';

const FIGURA_SET = new Set<string>(TIPOS_FIGURA);

// Letter: 8.5 x 11 inches, margins: 0.75" left/right -> 7.0" usable width = 10080 twips (dxa)
const CONTENT_WIDTH_IN = 7.0;
const CONTENT_WIDTH_DXA = 10080;

const CELL_BORDER = {
  top: { style: BorderStyle.SINGLE, size: 4, color: 'D9D9D9' },
  bottom: { style: BorderStyle.SINGLE, size: 4, color: 'D9D9D9' },
  left: { style: BorderStyle.SINGLE, size: 4, color: 'D9D9D9' },
  right: { style: BorderStyle.SINGLE, size: 4, color: 'D9D9D9' },
} as const;

const FICHA_BORDER = {
  top: { style: BorderStyle.SINGLE, size: 4, color: 'BBBBBB' },
  bottom: { style: BorderStyle.SINGLE, size: 4, color: 'BBBBBB' },
  left: { style: BorderStyle.SINGLE, size: 4, color: 'BBBBBB' },
  right: { style: BorderStyle.SINGLE, size: 4, color: 'BBBBBB' },
} as const;

export function nombreArchivo(paquete: PaqueteRuta): string {
  const { entrada, contenido } = paquete;
  const campos = [
    entrada.id_ruta,
    entrada.curso,
    entrada.asignatura,
    contenido.definiciones.titulo,
  ];
  const partes = campos.map((campo) => {
    const norm = String(campo)
      .normalize('NFC')
      .replace(/[<>:"/\\|?*\x00-\x1f\x7f]/g, '-');
    return norm.split(/\s+/).filter(Boolean).join(' ').replace(/^[ .]+|[ .]+$/g, '') || 'sin-dato';
  });
  let nombre = partes.join('_');
  if (Buffer.byteLength(nombre, 'utf-8') > 220) {
    const sufijo = `_${crypto.createHash('sha256').update(nombre, 'utf-8').digest('hex').slice(0, 10)}`;
    while (Buffer.byteLength(nombre + sufijo, 'utf-8') > 220) {
      nombre = nombre.slice(0, -1);
    }
    nombre = nombre.replace(/[ .]+$/g, '') + sufijo;
  }
  return nombre;
}

export function comprobarFormato(ruta: ContenidoRuta): void {
  for (const [key] of ETAPAS) {
    const etapa = ruta?.[key];
    if (
      !etapa ||
      !Array.isArray(etapa.cierre) ||
      !Array.isArray(etapa.actividades) ||
      etapa.actividades.some(
        (a) => !('contenido' in a) || 'tareas' in (a as unknown as Record<string, unknown>)
      )
    ) {
      throw new Error(
        'El JSON usa una estructura anterior. Este exportador requiere actividades con contenido ordenado y cierres como listas de bloques.'
      );
    }
  }
}

export function letra(numero: number): string {
  let n = numero;
  let resultado = '';
  while (n > 0) {
    n -= 1;
    resultado = String.fromCharCode(97 + (n % 26)) + resultado;
    n = Math.floor(n / 26);
  }
  return resultado;
}

function objetivosDocumento(paquete: PaqueteRuta): ObjetivoEntrada[] {
  if (Array.isArray(paquete.objetivos_aprendizaje) && paquete.objetivos_aprendizaje.length > 0) {
    return paquete.objetivos_aprendizaje;
  }
  if (paquete.version === '1.0.0' || paquete.version === '1.1.0') {
    return [
      {
        id: 'oa_1',
        codigo: paquete.entrada.oa_codigo ?? null,
        texto: paquete.entrada.oa_texto ?? '',
      },
    ];
  }
  return extraerObjetivos(paquete.entrada);
}

function partesObjetivo(textoOa: string): Array<[boolean, string]> {
  const partes: Array<[boolean, string]> = [];
  for (const rawLine of textoOa.split(/\r?\n/)) {
    const linea = rawLine.split(/\s+/).filter(Boolean).join(' ');
    if (!linea) continue;
    const m = /^(?:[•●▪◦‣·]|[-–*](?=\s))\s*(.*)/.exec(linea);
    if (m) {
      partes.push([true, m[1]]);
    } else if (partes.length > 0) {
      partes[partes.length - 1][1] += ` ${linea}`;
    } else {
      partes.push([false, linea]);
    }
  }
  return partes;
}

function textoParagraphs(contenido: string, options?: { sizePt?: number; spaceAfterPt?: number }): Paragraph[] {
  const size = (options?.sizePt ?? 11) * 2;
  const after = (options?.spaceAfterPt ?? 7) * 20;
  return contenido
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .map(
      (linea) =>
        new Paragraph({
          spacing: { after, line: 259 },
          children: [new TextRun({ text: linea, size, font: 'Calibri', color: '000000' })],
        })
    );
}

function buildTabla(encabezados: string[], filas: string[][]): FileChild[] {
  const isRubrica = encabezados.length === 2 && encabezados[0] === 'Nivel' && encabezados[1] === 'Desempeño';
  const widthsDxa = isRubrica
    ? [Math.round(1.6 * 1440), Math.round(5.4 * 1440)]
    : encabezados.map(() => Math.round(CONTENT_WIDTH_DXA / encabezados.length));

  const headerRow = new TableRow({
    tableHeader: true,
    cantSplit: true,
    children: encabezados.map(
      (label, idx) =>
        new TableCell({
          width: { size: widthsDxa[idx], type: WidthType.DXA },
          verticalAlign: VerticalAlign.CENTER,
          borders: CELL_BORDER,
          shading: { fill: 'DCE6ED', type: ShadingType.CLEAR, color: 'auto' },
          margins: { top: 90, bottom: 90, left: 90, right: 90 },
          children: [
            new Paragraph({
              spacing: { after: 80 },
              children: [new TextRun({ text: label, bold: true, size: 20, font: 'Calibri', color: '000000' })],
            }),
          ],
        })
    ),
  });

  const bodyRows = filas.map(
    (fila, rIdx) =>
      new TableRow({
        cantSplit: true,
        children: fila.map(
          (val, idx) =>
            new TableCell({
              width: { size: widthsDxa[idx], type: WidthType.DXA },
              verticalAlign: VerticalAlign.CENTER,
              borders: CELL_BORDER,
              shading: {
                fill: (rIdx + 1) % 2 === 0 ? 'F4F6F8' : 'FFFFFF',
                type: ShadingType.CLEAR,
                color: 'auto',
              },
              margins: { top: 90, bottom: 90, left: 90, right: 90 },
              children: [
                new Paragraph({
                  spacing: { after: 80 },
                  children: [new TextRun({ text: String(val), size: 20, font: 'Calibri', color: '000000' })],
                }),
              ],
            })
        ),
      })
  );

  return [
    new Table({
      width: { size: CONTENT_WIDTH_DXA, type: WidthType.DXA },
      columnWidths: widthsDxa,
      alignment: AlignmentType.CENTER,
      rows: [headerRow, ...bodyRows],
    }),
    new Paragraph({ spacing: { after: 80 }, children: [] }),
  ];
}

function buildLineasRespuesta(cantidad: number): FileChild[] {
  if (!cantidad || cantidad <= 0) return [];
  const rows: TableRow[] = [];
  for (let i = 0; i < cantidad; i++) {
    rows.push(
      new TableRow({
        height: { value: Math.round(0.28 * 1440), rule: 'atLeast' },
        children: [
          new TableCell({
            width: { size: CONTENT_WIDTH_DXA, type: WidthType.DXA },
            borders: {
              top: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
              left: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
              right: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
              bottom: { style: BorderStyle.SINGLE, size: 4, color: '888888' },
            },
            children: [
              new Paragraph({
                spacing: { before: 0, after: 0 },
                children: [new TextRun({ text: '', size: 20 })],
              }),
            ],
          }),
        ],
      })
    );
  }
  return [
    new Table({
      width: { size: CONTENT_WIDTH_DXA, type: WidthType.DXA },
      columnWidths: [CONTENT_WIDTH_DXA],
      alignment: AlignmentType.CENTER,
      rows,
    }),
    new Paragraph({ spacing: { before: 0, after: 60 }, children: [] }),
  ];
}

function buildBloques(elementos: BloqueContenido[]): FileChild[] {
  const out: FileChild[] = [];
  for (const b of elementos) {
    if (b.tipo === 'texto') {
      out.push(...textoParagraphs(b.texto));
    } else if (b.tipo === 'ecuacion') {
      out.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { before: 80, after: 80 },
          children: [createOmmlParagraphChild(b.latex) as unknown as ParagraphChild],
        })
      );
      if (b.explicacion) {
        out.push(...textoParagraphs(b.explicacion));
      }
    } else if (b.tipo === 'tabla') {
      out.push(...buildTabla(b.encabezados, b.filas));
    } else if (b.tipo === 'cuadricula') {
      const { png, width, height } = renderFigureToPng(b);
      const targetWidthIn = Math.min(4.5, b.columnas * 0.25, (4.0 * b.columnas) / b.filas);
      const widthPx = Math.round(targetWidthIn * 96);
      const heightPx = Math.max(24, Math.round((widthPx * height) / width));
      out.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          keepNext: true,
          spacing: { before: 60, after: 60 },
          children: [
            new ImageRun({
              type: 'png',
              data: png,
              transformation: { width: widthPx, height: heightPx },
              altText: { title: 'Cuadrícula', description: b.pie, name: 'Cuadrícula' },
            }),
          ],
        })
      );
      out.push(...textoParagraphs(b.pie, { sizePt: 10, spaceAfterPt: 9 }));
    } else if (FIGURA_SET.has(b.tipo)) {
      const fig = b;
      const { png, width, height } = renderFigureToPng(fig);
      const targetWidthIn = Math.min(6.2, CONTENT_WIDTH_IN);
      const widthPx = Math.round(targetWidthIn * 96);
      const heightPx = Math.max(40, Math.round((widthPx * height) / width));
      out.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          keepNext: true,
          spacing: { before: 80, after: 60 },
          children: [
            new ImageRun({
              type: 'png',
              data: png,
              transformation: { width: widthPx, height: heightPx },
              altText: { title: fig.titulo, description: fig.descripcion, name: fig.titulo },
            }),
          ],
        })
      );
      out.push(...textoParagraphs(fig.pie, { sizePt: 10, spaceAfterPt: 10 }));
    } else {
      throw new Error(`Tipo de bloque desconocido: ${(b as { tipo: string }).tipo}`);
    }
  }
  return out;
}

function buildBloquesActividad(contenido: BloqueActividad[]): FileChild[] {
  const out: FileChild[] = [];
  const contadores = { serie_ejercicios: 0, preguntas: 0 };

  for (const bloque of contenido) {
    if (bloque.tipo !== 'serie_ejercicios' && bloque.tipo !== 'preguntas') {
      out.push(...buildBloques([bloque]));
      continue;
    }

    if (bloque.tipo === 'serie_ejercicios') {
      out.push(...textoParagraphs(bloque.consigna));
      if (bloque.apoyo_visual && bloque.apoyo_visual.length > 0) {
        out.push(...buildBloques(bloque.apoyo_visual));
      }
      for (const item of bloque.ejercicios) {
        contadores.serie_ejercicios += 1;
        out.push(
          new Paragraph({
            keepNext: true,
            spacing: { before: 80, after: 40 },
            children: [
              new TextRun({
                text: `${letra(contadores.serie_ejercicios)})`,
                bold: true,
                size: 22,
                font: 'Calibri',
              }),
            ],
          })
        );
        out.push(...buildBloques(item.contenido));
        out.push(...buildLineasRespuesta(item.lineas_respuesta));
      }
    } else {
      if (bloque.introduccion) {
        out.push(...textoParagraphs(bloque.introduccion));
      }
      for (const item of bloque.items) {
        contadores.preguntas += 1;
        out.push(
          new Paragraph({
            keepNext: true,
            spacing: { before: 80, after: 40 },
            children: [
              new TextRun({
                text: `${letra(contadores.preguntas)})`,
                bold: true,
                size: 22,
                font: 'Calibri',
              }),
            ],
          })
        );
        out.push(...buildBloques(item.contenido));
        out.push(...buildLineasRespuesta(item.lineas_respuesta));
      }
    }
  }
  return out;
}

function buildFichaInicial(paquete: PaqueteRuta, objetivos: ObjetivoEntrada[]): Table {
  const { entrada, contenido } = paquete;
  const d = contenido.definiciones;
  const col0W = Math.round(CONTENT_WIDTH_DXA * 0.24);
  const col1W = CONTENT_WIDTH_DXA - col0W;

  const oaChildren: Paragraph[] = [];
  for (const oa of objetivos) {
    if (oa.codigo) {
      const displayCode = oa.codigo.split(/\s+/).join(' ').replace(/^.*?\bOA\s*/, 'OA ');
      oaChildren.push(
        new Paragraph({
          spacing: { after: 60 },
          children: [new TextRun({ text: displayCode, bold: true, size: 22, font: 'Calibri' })],
        })
      );
    }
    for (const [esVineta, texto] of partesObjetivo(oa.texto)) {
      oaChildren.push(
        new Paragraph({
          spacing: { after: 60 },
          bullet: esVineta ? { level: 0 } : undefined,
          children: [new TextRun({ text: texto, size: 22, font: 'Calibri' })],
        })
      );
    }
  }

  const rowsDef: Array<{ label: string; children: Paragraph[] }> = [
    {
      label: 'Asignatura',
      children: [new Paragraph({ spacing: { after: 60 }, children: [new TextRun({ text: entrada.asignatura, size: 22, font: 'Calibri' })] })],
    },
    {
      label: 'Curso',
      children: [new Paragraph({ spacing: { after: 60 }, children: [new TextRun({ text: entrada.curso, size: 22, font: 'Calibri' })] })],
    },
    {
      label: 'Código de la ruta',
      children: [new Paragraph({ spacing: { after: 60 }, children: [new TextRun({ text: entrada.id_ruta, size: 22, font: 'Calibri' })] })],
    },
    {
      label: 'Objetivos de aprendizaje',
      children: oaChildren.length > 0 ? oaChildren : [new Paragraph({ children: [] })],
    },
    {
      label: 'Producto',
      children: [new Paragraph({ spacing: { after: 60 }, children: [new TextRun({ text: d.producto, size: 22, font: 'Calibri' })] })],
    },
    {
      label: 'Duración',
      children: [
        new Paragraph({
          spacing: { after: 60 },
          children: [
            new TextRun({
              text: `${d.horas_pedagogicas} horas pedagógicas de 45 minutos`,
              size: 22,
              font: 'Calibri',
            }),
          ],
        }),
      ],
    },
    {
      label: 'Materiales',
      children: contenido.materiales.map(
        (m) =>
          new Paragraph({
            spacing: { after: 40 },
            children: [new TextRun({ text: m, size: 22, font: 'Calibri' })],
          })
      ),
    },
  ];

  return new Table({
    width: { size: CONTENT_WIDTH_DXA, type: WidthType.DXA },
    columnWidths: [col0W, col1W],
    alignment: AlignmentType.CENTER,
    rows: rowsDef.map(
      ({ label, children }) =>
        new TableRow({
          cantSplit: true,
          children: [
            new TableCell({
              width: { size: col0W, type: WidthType.DXA },
              verticalAlign: VerticalAlign.TOP,
              borders: FICHA_BORDER,
              shading: { fill: 'EAF0F6', type: ShadingType.CLEAR, color: 'auto' },
              margins: { top: 80, bottom: 80, left: 100, right: 100 },
              children: [
                new Paragraph({
                  spacing: { after: 60 },
                  children: [new TextRun({ text: label, bold: true, size: 22, font: 'Calibri' })],
                }),
              ],
            }),
            new TableCell({
              width: { size: col1W, type: WidthType.DXA },
              verticalAlign: VerticalAlign.TOP,
              borders: FICHA_BORDER,
              margins: { top: 80, bottom: 80, left: 100, right: 100 },
              children,
            }),
          ],
        })
    ),
  });
}

function indiceSoluciones(ruta: ContenidoRuta): Map<string, string> {
  const etiquetas = new Map<string, string>();
  for (const [key] of ETAPAS) {
    for (const act of ruta[key].actividades) {
      const base = `Actividad ${act.id}`;
      etiquetas.set(`${act.id}::NONE`, base);
      const contadores = { serie_ejercicios: 0, preguntas: 0 };
      for (const b of act.contenido) {
        if (b.tipo !== 'serie_ejercicios' && b.tipo !== 'preguntas') continue;
        const nombre = b.tipo === 'serie_ejercicios' ? 'ejercicio' : 'pregunta';
        const lista = b.tipo === 'serie_ejercicios' ? b.ejercicios : b.items;
        for (const item of lista) {
          contadores[b.tipo] += 1;
          etiquetas.set(`${act.id}::${item.id}`, `${base}, ${nombre} ${letra(contadores[b.tipo])}`);
        }
      }
    }
  }
  return etiquetas;
}

function createDocumentShell(titulo: string, tituloPie: string, children: FileChild[]): Document {
  return new Document({
    styles: {
      default: {
        document: {
          run: { font: 'Calibri', size: 22, color: '000000' },
          paragraph: { spacing: { after: 140, line: 259 } },
        },
        title: {
          run: { font: 'Calibri', size: 44, bold: true, color: '000000' },
          paragraph: { spacing: { after: 200 } },
        },
        heading1: {
          run: { font: 'Calibri', size: 32, bold: true, color: '000000' },
          paragraph: { spacing: { before: 240, after: 140 }, keepNext: true },
        },
        heading2: {
          run: { font: 'Calibri', size: 26, bold: true, color: '000000' },
          paragraph: { spacing: { before: 180, after: 100 }, keepNext: true },
        },
        heading3: {
          run: { font: 'Calibri', size: 22, bold: true, color: '000000' },
          paragraph: { spacing: { before: 140, after: 80 }, keepNext: true },
        },
      },
    },
    sections: [
      {
        properties: {
          page: {
            size: { width: Math.round(8.5 * 1440), height: Math.round(11 * 1440) },
            margin: {
              top: Math.round(0.7 * 1440),
              bottom: Math.round(0.85 * 1440),
              left: Math.round(0.75 * 1440),
              right: Math.round(0.75 * 1440),
            },
          },
        },
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                children: [
                  new TextRun({ text: `${tituloPie} · `, size: 18, font: 'Calibri', color: '333333' }),
                  new TextRun({ children: [PageNumber.CURRENT], size: 18, font: 'Calibri', color: '333333' }),
                ],
              }),
            ],
          }),
        },
        children: [
          new Paragraph({ heading: HeadingLevel.TITLE, children: [new TextRun({ text: titulo, font: 'Calibri', size: 44, bold: true, color: '000000' })] }),
          ...children,
        ],
      },
    ],
  });
}

function heading1(text: string, pageBreakBefore = false): Paragraph {
  return new Paragraph({
    heading: HeadingLevel.HEADING_1,
    pageBreakBefore,
    keepNext: true,
    children: [new TextRun({ text, font: 'Calibri', size: 32, bold: true, color: '000000' })],
  });
}

function heading2(text: string): Paragraph {
  return new Paragraph({
    heading: HeadingLevel.HEADING_2,
    keepNext: true,
    children: [new TextRun({ text, font: 'Calibri', size: 26, bold: true, color: '000000' })],
  });
}

export async function generarWordEstudiante(paquete: PaqueteRuta): Promise<Buffer> {
  const ruta = paquete.contenido;
  const entrada = paquete.entrada;
  const d = ruta.definiciones;
  comprobarFormato(ruta);
  validarFiguras(ruta, Boolean(entrada.incluir_figuras));

  const objetivos = objetivosDocumento(paquete);
  const children: FileChild[] = [];

  if (paquete.generacion?.modo === 'demostracion') {
    children.push(
      ...textoParagraphs(
        'Ejemplo técnico de demostración. No generado por la API ni validado para uso en aula.',
        { sizePt: 10 }
      )
    );
  }

  children.push(buildFichaInicial(paquete, objetivos));

  ETAPAS.forEach(([key, label], idx) => {
    const numero = idx + 1;
    const etapa = ruta[key];
    children.push(heading1(`Etapa ${numero} ${label}`, true));
    children.push(...textoParagraphs(etapa.introduccion));

    for (const act of etapa.actividades) {
      const actTitle = `Actividad ${act.id}${act.titulo ? ` · ${act.titulo}` : ''}`;
      children.push(heading2(actTitle));
      children.push(...buildBloquesActividad(act.contenido));
    }

    children.push(heading2('Revisa tu trabajo con tu docente'));
    children.push(...buildBloques(etapa.cierre));
  });

  children.push(heading1('Rúbrica del producto'));
  for (const criterio of ruta.rubrica) {
    children.push(heading2(criterio.criterio));
    children.push(
      ...buildTabla(
        ['Nivel', 'Desempeño'],
        [
          ['1 · Por lograr', criterio.por_lograr],
          ['2 · Inicial', criterio.inicial],
          ['3 · Logrado', criterio.logrado],
          ['4 · Excelencia', criterio.excelencia],
        ]
      )
    );
  }

  for (const anexo of ruta.anexos) {
    children.push(heading1(anexo.titulo));
    children.push(...buildBloques(anexo.contenido));
  }

  const doc = createDocumentShell(d.titulo, d.titulo, children);
  return Buffer.from(await Packer.toBuffer(doc));
}

export async function generarWordDocente(paquete: PaqueteRuta): Promise<Buffer> {
  const ruta = paquete.contenido;
  if (!ruta.revision_docente) {
    throw new Error('Esta ruta no contiene revisión docente.');
  }
  const entrada = paquete.entrada;
  const d = ruta.definiciones;
  comprobarFormato(ruta);
  validarFiguras(ruta, Boolean(entrada.incluir_figuras));

  const objetivos = objetivosDocumento(paquete);
  const etiquetasOa = new Map<string, string>();
  objetivos.forEach((oa, idx) => {
    etiquetasOa.set(oa.id, oa.codigo ?? `Objetivo ${idx + 1}`);
  });
  const etiquetasSoluciones = indiceSoluciones(ruta);

  const children: FileChild[] = [
    buildFichaInicial(paquete, objetivos),
    ...textoParagraphs(
      'Este documento contiene soluciones y orientaciones de revisión. La matriz de cobertura es una propuesta que requiere juicio docente; no certifica por sí sola la cobertura ni la exactitud del contenido.'
    ),
    heading1('Definiciones y procedencia'),
  ];

  const fieldLabels = {
    titulo: 'Título',
    producto: 'Producto',
    horas_pedagogicas: 'Horas pedagógicas',
  } as const;

  for (const campo of ['titulo', 'producto', 'horas_pedagogicas'] as const) {
    const origen = paquete.origen_definiciones[campo];
    children.push(heading2(fieldLabels[campo]));
    children.push(...textoParagraphs(String(d[campo])));
    children.push(
      ...textoParagraphs(
        `Origen: ${origen === 'aportado' ? 'aportado en la tabla' : 'propuesto por el modelo'}`
      )
    );
  }

  children.push(heading1('Alertas para revisar'));
  const alertas =
    ruta.revision_docente.alertas.length > 0
      ? ruta.revision_docente.alertas
      : ['No se declararon alertas. Esto no sustituye la revisión pedagógica.'];
  for (const alerta of alertas) {
    children.push(...textoParagraphs(alerta));
  }

  children.push(heading1('Cobertura de los objetivos de aprendizaje'));
  for (const item of ruta.revision_docente.cobertura_oa) {
    children.push(heading2(item.componente_oa));
    if (item.oa_id) {
      children.push(
        ...textoParagraphs(`Objetivo asociado: ${etiquetasOa.get(item.oa_id) ?? item.oa_id}`)
      );
    }
    children.push(...textoParagraphs(`Actividades: ${item.actividades.join(', ')}`));
    children.push(...textoParagraphs(item.evidencia));
  }

  children.push(heading1('Solucionario y retroalimentación'));
  for (const sol of ruta.revision_docente.solucionario) {
    const label = etiquetasSoluciones.get(`${sol.actividad_id}::${sol.item_id ?? 'NONE'}`) ?? `Actividad ${sol.actividad_id}`;
    children.push(heading2(label));
    children.push(...textoParagraphs(sol.orientacion));
    children.push(...buildBloques(sol.desarrollo));
  }

  const doc = createDocumentShell('Revisión docente de la ruta de aprendizaje', d.titulo, children);
  return Buffer.from(await Packer.toBuffer(doc));
}
