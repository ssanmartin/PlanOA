/** Compila referencias archivo.txt#seccion y prepara solicitudes para OpenAI Responses API. */
import fs from 'node:fs';
import path from 'node:path';
import Ajv2020 from 'ajv/dist/2020';
import { getDataDir } from './config';
import { extraerObjetivos, PATRON_COLUMNA_OA } from './objetivos';
import type {
  EntradaRuta,
  FuenteCurricularCompleta,
  FuenteCurricularMetadatos,
} from './types';

export function leerSecciones(filePath: string): Record<string, string> {
  const raw = fs.readFileSync(filePath, 'utf-8');
  const secciones: Record<string, string[]> = {};
  let actual: string | null = null;

  for (const linea of raw.split(/\r?\n/)) {
    const m = /^\[([a-zA-Z0-9_]+)\]$/.exec(linea.trim());
    if (m) {
      actual = m[1];
      if (actual in secciones) {
        throw new Error(`Sección duplicada: ${filePath}#${actual}`);
      }
      secciones[actual] = [];
    } else if (actual !== null) {
      secciones[actual].push(linea);
    } else if (linea.trim()) {
      throw new Error(`Texto fuera de una sección en ${filePath}`);
    }
  }

  const resultado: Record<string, string> = {};
  for (const [k, lines] of Object.entries(secciones)) {
    const val = lines.join('\n').trim();
    if (!val) {
      throw new Error(`Secciones ausentes o vacías en ${filePath}`);
    }
    resultado[k] = val;
  }
  if (Object.keys(resultado).length === 0) {
    throw new Error(`Secciones ausentes o vacías en ${filePath}`);
  }
  return resultado;
}

const schemaCache = new Map<string, Record<string, unknown>>();

export function cargarSchema(options: {
  incluirRevisionDocente?: boolean;
  incluirFiguras?: boolean;
} = {}): Record<string, unknown> {
  const incluirRevisionDocente = options.incluirRevisionDocente ?? true;
  const incluirFiguras = options.incluirFiguras ?? false;
  if (typeof incluirRevisionDocente !== 'boolean') {
    throw new Error('incluir_revision_docente debe ser true o false.');
  }
  if (typeof incluirFiguras !== 'boolean') {
    throw new Error('incluir_figuras debe ser un booleano.');
  }

  const cacheKey = `${incluirRevisionDocente}:${incluirFiguras}`;
  const cached = schemaCache.get(cacheKey);
  if (cached) return structuredClone(cached);

  const dataDir = getDataDir();
  const schemaPath = path.join(dataDir, 'schema', 'schema_ruta.json');
  const camposDir = path.resolve(dataDir, 'prompts', 'campos');
  const schema = JSON.parse(fs.readFileSync(schemaPath, 'utf-8')) as Record<string, unknown>;

  const properties = schema.properties as Record<string, unknown>;
  const defs = (schema.$defs ?? {}) as Record<string, Record<string, unknown>>;

  if (!incluirRevisionDocente) {
    delete properties.revision_docente;
    schema.required = (schema.required as string[]).filter((k) => k !== 'revision_docente');
    delete defs.solucion;
    delete defs.cobertura;
  }

  if (!incluirFiguras) {
    const referencias = new Set([
      '#/$defs/grafico_cartesiano',
      '#/$defs/diagrama',
      '#/$defs/figura_geometrica',
      '#/$defs/balanza',
    ]);
    for (const nombre of ['bloque', 'bloque_actividad']) {
      const def = defs[nombre];
      if (def && Array.isArray(def.anyOf)) {
        def.anyOf = (def.anyOf as Array<{ $ref?: string }>).filter(
          (x) => !x.$ref || !referencias.has(x.$ref)
        );
      }
    }
    delete defs.grafico_cartesiano;
    delete defs.diagrama;
    delete defs.figura_geometrica;
    delete defs.balanza;
  }

  const seccionCache = new Map<string, Record<string, string>>();

  function visitar(nodo: unknown): void {
    if (Array.isArray(nodo)) {
      for (const item of nodo) visitar(item);
      return;
    }
    if (nodo && typeof nodo === 'object') {
      const obj = nodo as Record<string, unknown>;
      if (typeof obj['x-prompt'] === 'string') {
        const referencia = obj['x-prompt'];
        delete obj['x-prompt'];
        const hashIdx = referencia.indexOf('#');
        if (hashIdx <= 0 || hashIdx === referencia.length - 1) {
          throw new Error(`Se espera archivo.txt#seccion: ${referencia}`);
        }
        const archivo = referencia.slice(0, hashIdx);
        const seccion = referencia.slice(hashIdx + 1);
        const resolved = path.resolve(camposDir, archivo);
        if (!resolved.startsWith(camposDir + path.sep)) {
          throw new Error('Una instrucción apunta fuera de prompts/campos.');
        }
        let secciones = seccionCache.get(resolved);
        if (!secciones) {
          secciones = leerSecciones(resolved);
          seccionCache.set(resolved, secciones);
        }
        if (!(seccion in secciones)) {
          throw new Error(`Sección inexistente: ${referencia}`);
        }
        obj.description = secciones[seccion];
      }
      for (const val of Object.values(obj)) {
        visitar(val);
      }
    }
  }

  visitar(schema);

  // Verify compiled schema is valid JSON Schema Draft 2020-12
  const ajv = new Ajv2020({ strict: false });
  ajv.validateSchema(schema);
  if (ajv.errors && ajv.errors.length > 0) {
    throw new Error(`Schema compilado inválido: ${ajv.errors[0].message}`);
  }

  schemaCache.set(cacheKey, schema);
  return structuredClone(schema);
}

export function construirSolicitud(
  fila: EntradaRuta,
  fuentes: FuenteCurricularCompleta[]
): {
  instrucciones: string;
  entrada: string;
  metadatos: FuenteCurricularMetadatos[];
} {
  const promptsDir = path.join(getDataDir(), 'prompts');
  const instruccionesPartes: string[] = [];
  for (const nombre of ['prompt_general.txt', 'uso_fuentes_curriculares.txt']) {
    const texto = fs.readFileSync(path.join(promptsDir, nombre), 'utf-8').trim();
    if (!texto) {
      throw new Error(`Prompt vacío: ${nombre}`);
    }
    instruccionesPartes.push(texto);
  }

  const datos: Record<string, unknown> = { ...fila };
  datos.ejercicios_por_oa = fila.ejercicios_por_oa ?? null;
  datos.objetivos_aprendizaje = extraerObjetivos(fila);
  for (const campo of Object.keys(datos)) {
    if (campo === 'oa_texto' || campo === 'oa_codigo' || PATRON_COLUMNA_OA.test(campo)) {
      delete datos[campo];
    }
  }

  const entrada = JSON.stringify(
    { datos_ruta: datos, fuentes_curriculares: fuentes },
    null,
    2
  );
  const metadatos: FuenteCurricularMetadatos[] = fuentes.map((f) => {
    const rest = { ...f } as Record<string, unknown>;
    delete rest.texto;
    return rest as unknown as FuenteCurricularMetadatos;
  });

  return {
    instrucciones: instruccionesPartes.join('\n\n'),
    entrada,
    metadatos,
  };
}
