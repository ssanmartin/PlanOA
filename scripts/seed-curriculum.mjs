import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const PROJECT_REF = 'sqnliwpmtbggufllxcua';
const API_URL = `https://api.supabase.com/v1/projects/${PROJECT_REF}/database/query`;
const ZIP_PATH = '/home/antigravity/upload/1cf488a1-eeb6-48d7-b0ab-f940d42069cb/rutas-de-aprendizaje-main.zip';
const INDEX_PATH = path.resolve(process.cwd(), 'data/curriculo/indice_curricular.json');

const token = process.env.SUPABASE_PLANOA_TOKEN;
if (!token) {
  throw new Error('Missing SUPABASE_PLANOA_TOKEN environment variable');
}

function sqlLiteral(value) {
  if (value === null || value === undefined) return 'NULL';
  const s = String(value).replace(/\0/g, '');
  // Use dollar-quoting with a deterministic tag not present in s
  let tag = 'planoa';
  while (s.includes(`$${tag}$`)) {
    tag += '_x';
  }
  return `$${tag}$${s}$${tag}$`;
}

function sqlJson(value) {
  return `${sqlLiteral(JSON.stringify(value))}::jsonb`;
}

function sqlIntArray(arr) {
  const nums = (arr || []).map((n) => Number.parseInt(String(n), 10)).filter(Number.isFinite);
  return `ARRAY[${nums.join(',')}]::integer[]`;
}

async function runSql(query, label) {
  const maxAttempts = 3;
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
      await new Promise((r) => setTimeout(r, 1000 * attempt));
      continue;
    }
    throw new Error(`${label} failed: HTTP ${res.status} ${text.slice(0, 500)}`);
  }
}

async function main() {
  const indice = JSON.parse(fs.readFileSync(INDEX_PATH, 'utf-8'));

  // 1. Seed documents
  const docValues = Object.entries(indice.documentos).map(([id, d]) => {
    return `(${sqlLiteral(id)}, ${sqlLiteral(d.titulo)}, ${sqlLiteral(d.url)}, ${sqlLiteral(d.edicion)}, ${sqlLiteral(d.sha256_pdf)}, ${sqlLiteral(d.sha256_paginas)}, ${sqlLiteral(d.archivo_paginas)}, ${sqlJson(d.observaciones || [])}, ${sqlLiteral(indice.fecha)})`;
  });
  await runSql(
    `INSERT INTO public.curriculum_documents (id, titulo, url, edicion, sha256_pdf, sha256_paginas, archivo_paginas, observaciones, fecha_repositorio)
     VALUES ${docValues.join(',\n')}
     ON CONFLICT (id) DO UPDATE SET
       titulo = EXCLUDED.titulo,
       url = EXCLUDED.url,
       edicion = EXCLUDED.edicion,
       sha256_pdf = EXCLUDED.sha256_pdf,
       sha256_paginas = EXCLUDED.sha256_paginas,
       archivo_paginas = EXCLUDED.archivo_paginas,
       observaciones = EXCLUDED.observaciones,
       fecha_repositorio = EXCLUDED.fecha_repositorio;`,
    'curriculum_documents'
  );
  console.log(`Seeded ${docValues.length} curriculum_documents`);

  // 2. Seed courses
  const courseValues = Object.entries(indice.cursos).map(([id, c]) => {
    return `(${sqlLiteral(id)}, ${sqlLiteral(c.asignatura)}, ${sqlLiteral(c.curso)}, ${sqlLiteral(c.prefijo)}, ${sqlLiteral(c.programa_id)}, ${sqlLiteral(c.base_id)}, ${sqlIntArray(c.paginas_orientaciones)}, ${sqlIntArray(c.paginas_transversales)}, ${sqlJson(c.unidades)})`;
  });
  await runSql(
    `INSERT INTO public.curriculum_courses (id, asignatura, curso, prefijo, programa_id, base_id, paginas_orientaciones, paginas_transversales, unidades)
     VALUES ${courseValues.join(',\n')}
     ON CONFLICT (id) DO UPDATE SET
       asignatura = EXCLUDED.asignatura,
       curso = EXCLUDED.curso,
       prefijo = EXCLUDED.prefijo,
       programa_id = EXCLUDED.programa_id,
       base_id = EXCLUDED.base_id,
       paginas_orientaciones = EXCLUDED.paginas_orientaciones,
       paginas_transversales = EXCLUDED.paginas_transversales,
       unidades = EXCLUDED.unidades;`,
    'curriculum_courses'
  );
  console.log(`Seeded ${courseValues.length} curriculum_courses`);

  // 3. Seed objectives
  const objValues = [];
  for (const [courseId, c] of Object.entries(indice.cursos)) {
    for (const [numStr, oa] of Object.entries(c.objetivos)) {
      const oaNumber = Number.parseInt(numStr, 10);
      const oaCode = `${c.prefijo} OA ${String(oaNumber).padStart(2, '0')}`;
      objValues.push(
        `(${sqlLiteral(courseId)}, ${oaNumber}, ${sqlLiteral(oaCode)}, ${sqlLiteral(oa.texto)}, ${sqlIntArray(oa.unidades)}, ${sqlIntArray(oa.paginas_bases)})`
      );
    }
  }
  const objChunkSize = 60;
  for (let i = 0; i < objValues.length; i += objChunkSize) {
    const chunk = objValues.slice(i, i + objChunkSize);
    await runSql(
      `INSERT INTO public.curriculum_objectives (course_id, oa_number, oa_code, texto, unidades, paginas_bases)
       VALUES ${chunk.join(',\n')}
       ON CONFLICT (course_id, oa_number) DO UPDATE SET
         oa_code = EXCLUDED.oa_code,
         texto = EXCLUDED.texto,
         unidades = EXCLUDED.unidades,
         paginas_bases = EXCLUDED.paginas_bases;`,
      `curriculum_objectives[${i}..${i + chunk.length}]`
    );
  }
  console.log(`Seeded ${objValues.length} curriculum_objectives`);

  // 4. Seed pages directly from zip
  let totalPages = 0;
  for (const [docId, doc] of Object.entries(indice.documentos)) {
    const entryPath = `rutas-de-aprendizaje-main/fuentes/curriculo/${doc.archivo_paginas}`;
    const raw = execFileSync('unzip', ['-p', ZIP_PATH, entryPath], {
      maxBuffer: 20 * 1024 * 1024,
      encoding: 'utf-8',
    });
    const pages = JSON.parse(raw);
    const batchSize = 55;
    for (let i = 0; i < pages.length; i += batchSize) {
      const chunk = pages.slice(i, i + batchSize);
      const values = chunk.map(
        (p) => `(${sqlLiteral(docId)}, ${Number.parseInt(String(p.pagina_pdf), 10)}, ${sqlLiteral(p.texto || '')})`
      );
      await runSql(
        `INSERT INTO public.curriculum_pages (document_id, page_number, texto)
         VALUES ${values.join(',\n')}
         ON CONFLICT (document_id, page_number) DO UPDATE SET
           texto = EXCLUDED.texto;`,
        `curriculum_pages:${docId}[${i}..${i + chunk.length}]`
      );
    }
    totalPages += pages.length;
    console.log(`  Seeded ${pages.length} pages for ${docId}`);
  }
  console.log(`Total seeded pages: ${totalPages}`);

  // 5. Verify counts
  const counts = await runSql(
    `SELECT
       (SELECT count(*)::int FROM public.curriculum_documents) AS docs,
       (SELECT count(*)::int FROM public.curriculum_courses) AS courses,
       (SELECT count(*)::int FROM public.curriculum_objectives) AS objectives,
       (SELECT count(*)::int FROM public.curriculum_pages) AS pages;`,
    'verify_counts'
  );
  console.log('Verification counts:', JSON.stringify(counts));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
