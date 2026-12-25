import { execFileSync } from 'node:child_process';

const PROJECT_REF = 'sqnliwpmtbggufllxcua';
const API_URL = `https://api.supabase.com/v1/projects/${PROJECT_REF}/database/query`;
const DEFAULT_TAR =
  '/home/antigravity/upload/eaa23a39-fc8f-4a52-a2e4-e6eb537b0bd2/MINEDUC_OA_e_indicadores.tsv.tar.gz';

const tarPath = process.argv[2] || DEFAULT_TAR;
const token = process.env.SUPABASE_PLANOA_TOKEN;
if (!token) {
  throw new Error('Missing SUPABASE_PLANOA_TOKEN environment variable');
}

function sqlLiteral(value) {
  if (value === null || value === undefined) return 'NULL';
  const s = String(value).replace(/\0/g, '');
  let tag = 'ind';
  while (s.includes(`$${tag}$`)) {
    tag += 'x';
  }
  return `$${tag}$${s}$${tag}$`;
}

function slugify(s) {
  return String(s)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[°º]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

const ASIG_SLUG_ALIAS = {
  'lengua-y-literatura': 'lengua-literatura',
  'historia-geografia-y-ciencias-sociales': 'historia-geografia-ciencias-sociales',
};

function makeCourseId(asignatura, curso) {
  const rawAsig = slugify(asignatura);
  const asigSlug = ASIG_SLUG_ALIAS[rawAsig] || rawAsig;
  const cursoSlug = slugify(curso);
  return `${asigSlug}_${cursoSlug}`;
}

function getCursoOrden(curso) {
  const norm = slugify(curso);
  const m = /^(\d+)-(basico|medio)$/.exec(norm);
  if (!m) return 0;
  const num = Number.parseInt(m[1], 10);
  return m[2] === 'basico' ? num : 8 + num;
}

function derivePrefix(oaCode) {
  const parts = String(oaCode).trim().split(/\s+/);
  return parts[0] || null;
}

function parseOaNumberAndSort(oaCode, tipo) {
  const code = String(oaCode).trim();
  if (tipo === 'conocimiento') {
    const m = /(\d+)\s*$/.exec(code);
    const num = m ? Number.parseInt(m[1], 10) : null;
    return { oaNumber: num, sortOrder: num ?? 999 };
  }
  const baseOffset = tipo === 'habilidad' ? 1000 : 2000;
  const mLetter = /\b([A-Za-z])\s*$/.exec(code);
  if (mLetter) {
    const letterIdx = mLetter[1].toUpperCase().charCodeAt(0) - 64; // A=1..Z=26
    return { oaNumber: null, sortOrder: baseOffset + letterIdx };
  }
  const mNum = /(\d+)\s*$/.exec(code);
  if (mNum) {
    return { oaNumber: null, sortOrder: baseOffset + Number.parseInt(mNum[1], 10) };
  }
  return { oaNumber: null, sortOrder: baseOffset + 99 };
}

function parseTsv(content) {
  let text = content;
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === '\t') {
      row.push(field);
      field = '';
    } else if (ch === '\r') {
      if (text[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else if (ch === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  const headers = rows[0].map((h) => h.trim());
  const records = [];
  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    if (r.length === 1 && !r[0].trim()) continue;
    if (r.length !== headers.length) {
      throw new Error(`Row ${i + 1} has ${r.length} columns, expected ${headers.length}`);
    }
    const obj = {};
    for (let j = 0; j < headers.length; j++) {
      obj[headers[j]] = r[j].trim();
    }
    records.push(obj);
  }
  return records;
}

async function runSql(query, label) {
  const maxAttempts = 4;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const res = await fetch(API_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ query }),
    });
    if (res.ok) {
      return res.json();
    }
    const text = await res.text();
    if (attempt < maxAttempts && (res.status >= 500 || res.status === 429)) {
      console.warn(`[retry ${attempt}] ${label}: HTTP ${res.status} - ${text.slice(0, 200)}`);
      await new Promise((r) => setTimeout(r, 1200 * attempt));
      continue;
    }
    throw new Error(`${label} failed: HTTP ${res.status} ${text.slice(0, 600)}`);
  }
}

async function main() {
  console.log(`Extracting TSV from ${tarPath}...`);
  const listOutput = execFileSync('tar', ['-tzf', tarPath], { encoding: 'utf-8' })
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.endsWith('.tsv'));
  if (listOutput.length === 0) {
    throw new Error('No .tsv file found inside archive');
  }
  const tsvEntry = listOutput[0];
  console.log(`Reading entry: ${tsvEntry}`);
  const raw = execFileSync('tar', ['-xOzf', tarPath, tsvEntry], {
    maxBuffer: 40 * 1024 * 1024,
    encoding: 'utf-8',
  });
  const rows = parseTsv(raw);
  console.log(`Parsed ${rows.length} TSV rows.`);

  // Collect unique courses and objectives
  const coursesMap = new Map();
  const objectivesMap = new Map();

  for (const r of rows) {
    const extId = r['ID OA'];
    const ciclo = r['Ciclo'];
    const curso = r['Curso'];
    const asignatura = r['Asignatura'];
    const plan = r['Plan'];
    const ejeNucleo = r['Eje / Núcleo'] || null;
    const tipoObjetivo = r['Tipo de objetivo'];
    const oaCode = r['Código OA'];
    const texto = r['Objetivo de aprendizaje'];
    const estadoCurricular = r['Estado curricular'];
    const fuenteOa = r['Fuente OA'];

    const courseId = makeCourseId(asignatura, curso);
    if (!coursesMap.has(courseId)) {
      coursesMap.set(courseId, {
        id: courseId,
        asignatura,
        curso,
        ciclo,
        plan,
        curso_orden: getCursoOrden(curso),
        prefijo: derivePrefix(oaCode),
      });
    }

    if (!objectivesMap.has(extId)) {
      const { oaNumber, sortOrder } = parseOaNumberAndSort(oaCode, tipoObjetivo);
      objectivesMap.set(extId, {
        course_id: courseId,
        external_oa_id: extId,
        oa_number: oaNumber,
        oa_code: oaCode,
        texto,
        eje_nucleo: ejeNucleo,
        tipo_objetivo: tipoObjetivo,
        estado_curricular: estadoCurricular,
        fuente_oa: fuenteOa,
        oa_sort_order: sortOrder,
      });
    }
  }

  // 1. Upsert courses (preserve existing PDF metadata columns!)
  const courses = Array.from(coursesMap.values());
  const courseValues = courses.map(
    (c) =>
      `(${sqlLiteral(c.id)}, ${sqlLiteral(c.asignatura)}, ${sqlLiteral(c.curso)}, ${sqlLiteral(c.prefijo)}, ${sqlLiteral(c.ciclo)}, ${sqlLiteral(c.plan)}, ${c.curso_orden})`
  );
  await runSql(
    `INSERT INTO public.curriculum_courses (id, asignatura, curso, prefijo, ciclo, plan, curso_orden)
     VALUES ${courseValues.join(',\n')}
     ON CONFLICT (id) DO UPDATE SET
       asignatura = EXCLUDED.asignatura,
       curso = EXCLUDED.curso,
       ciclo = EXCLUDED.ciclo,
       plan = EXCLUDED.plan,
       curso_orden = EXCLUDED.curso_orden,
       prefijo = COALESCE(public.curriculum_courses.prefijo, EXCLUDED.prefijo);`,
    'upsert_courses'
  );
  console.log(`Upserted ${courses.length} curriculum_courses.`);

  // 2. Upsert objectives in batches of 80 (preserve existing unidades/paginas_bases!)
  const objectives = Array.from(objectivesMap.values());
  const objBatchSize = 80;
  for (let i = 0; i < objectives.length; i += objBatchSize) {
    const chunk = objectives.slice(i, i + objBatchSize);
    const values = chunk.map(
      (o) =>
        `(${sqlLiteral(o.course_id)}, ${o.oa_number === null ? 'NULL' : o.oa_number}, ${sqlLiteral(o.oa_code)}, ${sqlLiteral(o.texto)}, ${sqlLiteral(o.external_oa_id)}, ${sqlLiteral(o.eje_nucleo)}, ${sqlLiteral(o.tipo_objetivo)}, ${sqlLiteral(o.estado_curricular)}, ${sqlLiteral(o.fuente_oa)}, ${o.oa_sort_order})`
    );
    await runSql(
      `INSERT INTO public.curriculum_objectives (course_id, oa_number, oa_code, texto, external_oa_id, eje_nucleo, tipo_objetivo, estado_curricular, fuente_oa, oa_sort_order)
       VALUES ${values.join(',\n')}
       ON CONFLICT (course_id, oa_code) DO UPDATE SET
         external_oa_id = EXCLUDED.external_oa_id,
         oa_number = COALESCE(EXCLUDED.oa_number, public.curriculum_objectives.oa_number),
         texto = EXCLUDED.texto,
         eje_nucleo = EXCLUDED.eje_nucleo,
         tipo_objetivo = EXCLUDED.tipo_objetivo,
         estado_curricular = EXCLUDED.estado_curricular,
         fuente_oa = EXCLUDED.fuente_oa,
         oa_sort_order = EXCLUDED.oa_sort_order;`,
      `upsert_objectives[${i}..${i + chunk.length}]`
    );
  }
  console.log(`Upserted ${objectives.length} curriculum_objectives.`);

  // 3. Build external_oa_id -> objective_id lookup
  const idRows = await runSql(
    `SELECT id, external_oa_id FROM public.curriculum_objectives WHERE external_oa_id IS NOT NULL;`,
    'fetch_objective_ids'
  );
  const extToId = new Map();
  for (const r of idRows) {
    extToId.set(r.external_oa_id, Number(r.id));
  }
  console.log(`Loaded ${extToId.size} external_oa_id mappings.`);
  if (extToId.size !== objectives.length) {
    throw new Error(`Expected ${objectives.length} external_oa_id mappings, got ${extToId.size}`);
  }

  // 4. Upsert indicators in batches of 180
  const indBatchSize = 180;
  let totalInd = 0;
  for (let i = 0; i < rows.length; i += indBatchSize) {
    const chunk = rows.slice(i, i + indBatchSize);
    const values = chunk.map((r) => {
      const extId = r['ID OA'];
      const objId = extToId.get(extId);
      if (!objId) throw new Error(`Missing objective_id for external_oa_id=${extId}`);
      const indNum = Number.parseInt(r['N.º indicador'], 10);
      return `(${objId}, ${sqlLiteral(extId)}, ${indNum}, ${sqlLiteral(r['Indicador de evaluación'])}, ${sqlLiteral(r['Alcance del indicador'])}, ${sqlLiteral(r['Fuente indicadores'])})`;
    });
    await runSql(
      `INSERT INTO public.curriculum_indicators (objective_id, external_oa_id, indicator_number, texto, alcance, fuente_indicadores)
       VALUES ${values.join(',\n')}
       ON CONFLICT (objective_id, indicator_number) DO UPDATE SET
         external_oa_id = EXCLUDED.external_oa_id,
         texto = EXCLUDED.texto,
         alcance = EXCLUDED.alcance,
         fuente_indicadores = EXCLUDED.fuente_indicadores;`,
      `upsert_indicators[${i}..${i + chunk.length}]`
    );
    totalInd += chunk.length;
    if ((i / indBatchSize) % 15 === 0 || i + indBatchSize >= rows.length) {
      console.log(`  Seeded ${totalInd}/${rows.length} indicators...`);
    }
  }

  // 5. Verify final counts
  const counts = await runSql(
    `SELECT
       (SELECT count(*)::int FROM public.curriculum_documents) AS docs,
       (SELECT count(*)::int FROM public.curriculum_courses) AS courses,
       (SELECT count(*)::int FROM public.curriculum_objectives) AS objectives,
       (SELECT count(*)::int FROM public.curriculum_indicators) AS indicators,
       (SELECT count(*)::int FROM public.curriculum_pages) AS pages;`,
    'verify_counts'
  );
  console.log('Verification counts:', JSON.stringify(counts));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
