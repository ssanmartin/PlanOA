/** Conversor explícito de LaTeX -> MathML (KaTeX) -> Word OMML (m:oMathPara). */
import { ImportedXmlComponent } from 'docx';
import { XMLParser } from 'fast-xml-parser';
import katex from 'katex';

type OrderedNode = Record<string, unknown>;

const MATH_NS = 'http://schemas.openxmlformats.org/officeDocument/2006/math';

const parser = new XMLParser({
  preserveOrder: true,
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  trimValues: false,
  processEntities: true,
});

function escXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function mEl(tag: string, children: string[] = [], attrs = ''): string {
  if (children.length === 0) return `<m:${tag}${attrs}/>`;
  return `<m:${tag}${attrs}>${children.join('')}</m:${tag}>`;
}

function mRun(text: string): string {
  return `<m:r><m:t xml:space="preserve">${escXml(text)}</m:t></m:r>`;
}

function getTagName(node: OrderedNode): string | null {
  for (const key of Object.keys(node)) {
    if (key !== ':@') return key;
  }
  return null;
}

function getChildren(node: OrderedNode): OrderedNode[] {
  const tag = getTagName(node);
  if (!tag || tag === '#text') return [];
  const val = node[tag];
  return Array.isArray(val) ? (val as OrderedNode[]) : [];
}

function getAttrs(node: OrderedNode): Record<string, string> {
  return (node[':@'] as Record<string, string> | undefined) ?? {};
}

function collectText(node: OrderedNode): string {
  const tag = getTagName(node);
  if (!tag) return '';
  if (tag === '#text') return String(node['#text'] ?? '');
  return getChildren(node).map(collectText).join('');
}

function localTag(tag: string): string {
  const idx = tag.indexOf(':');
  return idx >= 0 ? tag.slice(idx + 1) : tag;
}

function filterElementChildren(children: OrderedNode[]): OrderedNode[] {
  return children.filter((c) => {
    const t = getTagName(c);
    return t !== null && t !== '#text';
  });
}

const ACCENTS: Record<string, string> = {
  '^': '\u0302',
  '~': '\u0303',
  '\u02dc': '\u0303',
  '\u02c6': '\u0302',
  '\u2192': '\u20d7',
  '\u2190': '\u20d6',
  '.': '\u0307',
  '\u02d9': '\u0307',
  '\u00a8': '\u0308',
  '\u0302': '\u0302',
  '\u0303': '\u0303',
  '\u0307': '\u0307',
  '\u0308': '\u0308',
  '\u20d7': '\u20d7',
  '\u20d6': '\u20d6',
};

const BAR_CHARS = new Set(['\u00af', '\u2015', '\u203e', '\u0304', '\u0305', '\u2212', '¯', '―']);

function convertNode(node: OrderedNode, latex: string): string[] {
  const rawTag = getTagName(node);
  if (!rawTag || rawTag === '#text') return [];
  const tag = localTag(rawTag);
  const children = filterElementChildren(getChildren(node));
  const attrs = getAttrs(node);

  if (tag === 'semantics') {
    // Take only the rendered MathML presentation branch, ignore <annotation>
    return children.length > 0 ? convertNode(children[0], latex) : [];
  }

  if (tag === 'math' || tag === 'mrow' || tag === 'mstyle' || tag === 'mpadded' || tag === 'mphantom') {
    return children.flatMap((c) => convertNode(c, latex));
  }

  if (tag === 'mi' || tag === 'mn' || tag === 'mo' || tag === 'mtext') {
    const t = collectText(node);
    if (!t) return [];
    return [mRun(t)];
  }

  if (tag === 'mspace') {
    return [mRun(' ')];
  }

  if (tag === 'mover') {
    if (children.length !== 2) {
      throw new Error(`mover requiere una base y una expresión superior. LaTeX: ${latex}`);
    }
    const [base, superior] = children;
    const signo = collectText(superior).trim();
    const supTag = localTag(getTagName(superior) ?? '');
    const esOperador = supTag === 'mo';

    if (esOperador && BAR_CHARS.has(signo)) {
      return [mEl('bar', [mEl('barPr', [mEl('pos', [], ' m:val="top"')]), mEl('e', convertNode(base, latex))])];
    }
    if (esOperador && signo in ACCENTS) {
      return [
        mEl('acc', [
          mEl('accPr', [mEl('chr', [], ` m:val="${escXml(ACCENTS[signo])}"`)]),
          mEl('e', convertNode(base, latex)),
        ]),
      ];
    }
    return [mEl('limUpp', [mEl('e', convertNode(base, latex)), mEl('lim', convertNode(superior, latex))])];
  }

  if (tag === 'munder') {
    if (children.length !== 2) {
      return children.flatMap((c) => convertNode(c, latex));
    }
    const [base, inferior] = children;
    return [mEl('limLow', [mEl('e', convertNode(base, latex)), mEl('lim', convertNode(inferior, latex))])];
  }

  if (tag === 'munderover') {
    if (children.length !== 3) {
      return children.flatMap((c) => convertNode(c, latex));
    }
    const [base, inferior, superior] = children;
    return [
      mEl('limUpp', [
        mEl('e', [mEl('limLow', [mEl('e', convertNode(base, latex)), mEl('lim', convertNode(inferior, latex))])]),
        mEl('lim', convertNode(superior, latex)),
      ]),
    ];
  }

  if (tag === 'msup') {
    return [
      mEl('sSup', [
        mEl('e', convertNode(children[0], latex)),
        mEl('sup', convertNode(children[1], latex)),
      ]),
    ];
  }

  if (tag === 'msub') {
    return [
      mEl('sSub', [
        mEl('e', convertNode(children[0], latex)),
        mEl('sub', convertNode(children[1], latex)),
      ]),
    ];
  }

  if (tag === 'msubsup') {
    return [
      mEl('sSubSup', [
        mEl('e', convertNode(children[0], latex)),
        mEl('sub', convertNode(children[1], latex)),
        mEl('sup', convertNode(children[2], latex)),
      ]),
    ];
  }

  if (tag === 'mfrac') {
    const thickness = attrs['@_linethickness'];
    if (thickness === '0' || thickness === '0px') {
      throw new Error('No se admiten fracciones sin barra o binomiales en el exportador actual.');
    }
    return [
      mEl('f', [
        mEl('num', convertNode(children[0], latex)),
        mEl('den', convertNode(children[1], latex)),
      ]),
    ];
  }

  if (tag === 'msqrt') {
    return [
      mEl('rad', [
        mEl('radPr', [mEl('degHide', [], ' m:val="1"')]),
        mEl('deg'),
        mEl('e', children.flatMap((c) => convertNode(c, latex))),
      ]),
    ];
  }

  if (tag === 'mroot') {
    return [
      mEl('rad', [
        mEl('radPr'),
        mEl('deg', convertNode(children[1], latex)),
        mEl('e', convertNode(children[0], latex)),
      ]),
    ];
  }

  if (tag === 'mtable') {
    const rows = children.filter((c) => localTag(getTagName(c) ?? '') === 'mtr');
    const mrXml = rows.map((row) => {
      const cells = filterElementChildren(getChildren(row)).filter(
        (c) => localTag(getTagName(c) ?? '') === 'mtd'
      );
      return mEl(
        'mr',
        cells.map((cell) => mEl('e', convertNode(cell, latex)))
      );
    });
    return [mEl('m', mrXml)];
  }

  if (tag === 'mtd' || tag === 'mtr') {
    return children.flatMap((c) => convertNode(c, latex));
  }

  if (tag === 'mfenced') {
    const open = attrs['@_open'] ?? '(';
    const close = attrs['@_close'] ?? ')';
    return [
      mEl('d', [
        mEl('dPr', [
          mEl('begChr', [], ` m:val="${escXml(open)}"`),
          mEl('endChr', [], ` m:val="${escXml(close)}"`),
        ]),
        mEl('e', children.flatMap((c) => convertNode(c, latex))),
      ]),
    ];
  }

  // Fallback: unwrap unknown grouping elements that only carry text/children cleanly
  if (tag === 'menclose') {
    const notation = attrs['@_notation'] ?? '';
    if (notation.includes('top')) {
      return [
        mEl('bar', [
          mEl('barPr', [mEl('pos', [], ' m:val="top"')]),
          mEl('e', children.flatMap((c) => convertNode(c, latex))),
        ]),
      ];
    }
    return children.flatMap((c) => convertNode(c, latex));
  }

  if (children.length > 0) {
    return children.flatMap((c) => convertNode(c, latex));
  }

  throw new Error(
    `Construcción matemática no soportada: ${tag}. LaTeX: ${JSON.stringify(latex)}. ` +
      'Conserva el JSON y revisa esta expresión en el exportador.'
  );
}

export function latexToOmmlXml(latex: string): string {
  const renderedHtml = katex.renderToString(latex, {
    output: 'mathml',
    throwOnError: true,
    strict: false,
  });
  const match = /<math[\s\S]*<\/math>/.exec(renderedHtml);
  if (!match) {
    throw new Error(`No se pudo extraer MathML de KaTeX para: ${latex}`);
  }
  const parsed = parser.parse(match[0]) as OrderedNode[];
  const mathNode = parsed.find((n) => localTag(getTagName(n) ?? '') === 'math');
  if (!mathNode) {
    throw new Error(`Estructura MathML inválida para: ${latex}`);
  }
  const inner = convertNode(mathNode, latex);
  return `<m:oMathPara xmlns:m="${MATH_NS}">${mEl('oMath', inner)}</m:oMathPara>`;
}

export function createOmmlParagraphChild(latex: string): ImportedXmlComponent {
  const xml = latexToOmmlXml(latex);
  const comp = ImportedXmlComponent.fromXmlString(xml);
  // ImportedXmlComponent wraps parsed top-level elements inside an empty root or directly returns root[0];
  // unwrap if docx wraps in a placeholder root.
  const maybeRoot = comp as unknown as { root?: ImportedXmlComponent[] };
  if (maybeRoot.root && maybeRoot.root.length === 1 && maybeRoot.root[0] instanceof ImportedXmlComponent) {
    return maybeRoot.root[0];
  }
  return comp;
}
