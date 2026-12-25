/** Lectura y validación de tablas CSV/XLSX y filas de entrada contra schema_entrada.json. */
import fs from 'node:fs';
import path from 'node:path';
import Ajv2020 from 'ajv/dist/2020';
import addFormats from 'ajv-formats';
import ExcelJS from 'exceljs';
import { getDataDir } from './config';
import { extraerObjetivos } from './objetivos';
import { interpretarFiguras } from './opciones';
import type { EntradaRuta } from './types';

function texto(valor: unknown): string | null {
  if (valor === null || valor === undefined) return null;
  if (typeof valor === 'number') {
    if (Number.isInteger(valor)) return String(valor);
    if (Number.isFinite(valor)) return String(valor).trim() || null;
    return null;
  }
  const s = String(valor).trim();
  return s || null;
}

let cachedSchema: Record<string, unknown> | null = null;
let cachedValidate: ReturnType<Ajv2020['compile']> | null = null;

export function leerSchemaEntrada(): Record<string, unknown> {
  if (cachedSchema) return cachedSchema;
  const schemaPath = path.join(getDataDir(), 'schema', 'schema_entrada.json');
  cachedSchema = JSON.parse(fs.readFileSync(schemaPath, 'utf-8')) as Record<string, unknown>;
  return cachedSchema;
}

function getValidator() {
  if (cachedValidate) return cachedValidate;
  const ajv = new Ajv2020({ strict: false, allErrors: true });
  addFormats(ajv);
  cachedValidate = ajv.compile(leerSchemaEntrada());
  return cachedValidate;
}

function detectDelimiter(sample: string): string {
  const firstLine = sample.split(/\r?\n/)[0] ?? '';
  const candidates = [',', ';', '\t'];
  let best = ',';
  let bestCount = -1;
  for (const delim of candidates) {
    let inQuotes = false;
    let count = 0;
    for (let i = 0; i < firstLine.length; i++) {
      const ch = firstLine[i];
      if (ch === '"') {
        if (inQuotes && firstLine[i + 1] === '"') {
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (!inQuotes && ch === delim) {
        count++;
      }
    }
    if (count > bestCount) {
      bestCount = count;
      best = delim;
    }
  }
  return best;
}

function parseCsvRows(content: string, delimiter: string): Array<{ lineNum: number; values: string[] }> {
  const rows: Array<{ lineNum: number; values: string[] }> = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;
  let lineNum = 1;
  let rowStartLine = 1;

  for (let i = 0; i < content.length; i++) {
    const ch = content[i];
    if (inQuotes) {
      if (ch === '"') {
        if (content[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        if (ch === '\n') lineNum++;
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(field);
      field = '';
    } else if (ch === '\r') {
      if (content[i + 1] === '\n') i++;
      row.push(field);
      rows.push({ lineNum: rowStartLine, values: row });
      row = [];
      field = '';
      lineNum++;
      rowStartLine = lineNum;
    } else if (ch === '\n') {
      row.push(field);
      rows.push({ lineNum: rowStartLine, values: row });
      row = [];
      field = '';
      lineNum++;
      rowStartLine = lineNum;
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push({ lineNum: rowStartLine, values: row });
  }

  return rows;
}

export function parseCsvBuffer(buffer: Buffer): {
  headers: string[];
  records: Array<{ lineNum: number; values: unknown[] }>;
} {
  let content = buffer.toString('utf-8');
  if (content.charCodeAt(0) === 0xfeff) {
    content = content.slice(1);
  }
  const delimiter = detectDelimiter(content.slice(0, 8192));
  const parsed = parseCsvRows(content, delimiter);
  if (parsed.length === 0) {
    return { headers: [], records: [] };
  }
  const headers = parsed[0].values;
  const records = parsed.slice(1).map((r) => ({ lineNum: r.lineNum, values: r.values }));
  return { headers, records };
}

function normalizeCellValue(cell: ExcelJS.Cell, rowNumber: number): unknown {
  if (cell.type === ExcelJS.ValueType.Formula || (cell.value && typeof cell.value === 'object' && 'formula' in cell.value)) {
    throw new Error(`Fila ${rowNumber}: reemplaza las fórmulas por valores antes de generar.`);
  }
  const val = cell.value;
  if (val === null || val === undefined) return null;
  if (typeof val === 'object') {
    if ('richText' in val && Array.isArray(val.richText)) {
      return val.richText.map((part) => part.text).join('');
    }
    if ('text' in val && typeof val.text === 'string') {
      return val.text;
    }
    if ('result' in val) {
      return val.result;
    }
    if (val instanceof Date) {
      return val.toISOString();
    }
  }
  return val;
}

export async function parseXlsxBuffer(
  buffer: Buffer,
  hoja = 'Rutas'
): Promise<{
  headers: string[];
  records: Array<{ lineNum: number; values: unknown[] }>;
}> {
  const workbook = new ExcelJS.Workbook();
  // exceljs accepts Node Buffer directly at runtime
  await workbook.xlsx.load(buffer as unknown as ArrayBuffer);
  const sheetNames = workbook.worksheets.map((w) => w.name);
  const worksheet = workbook.getWorksheet(hoja);
  if (!worksheet) {
    throw new Error(
      `No existe la hoja '${hoja}'. Disponibles: ${JSON.stringify(sheetNames)}`
    );
  }

  const headerRow = worksheet.getRow(1);
  const colCount = Math.max(headerRow.cellCount, worksheet.columnCount);
  const headers: string[] = [];
  for (let c = 1; c <= colCount; c++) {
    const val = normalizeCellValue(headerRow.getCell(c), 1);
    headers.push(val === null || val === undefined ? '' : String(val));
  }

  const records: Array<{ lineNum: number; values: unknown[] }> = [];
  worksheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
    if (rowNumber === 1) return;
    const width = Math.max(colCount, row.cellCount);
    const values: unknown[] = [];
    for (let c = 1; c <= width; c++) {
      values.push(normalizeCellValue(row.getCell(c), rowNumber));
    }
    records.push({ lineNum: rowNumber, values });
  });

  return { headers, records };
}

export function validarTablaEntrada(
  rawHeaders: unknown[],
  records: Array<{ lineNum: number; values: unknown[] }>
): EntradaRuta[] {
  const schema = leerSchemaEntrada();
  const properties = (schema.properties ?? {}) as Record<string, unknown>;
  const required = (schema.required ?? []) as string[];
  const patternProps = Object.keys((schema.patternProperties ?? {}) as Record<string, unknown>);

  const headers = rawHeaders.map((h) => texto(h) ?? '');
  while (headers.length > 0 && !headers[headers.length - 1]) {
    headers.pop();
  }
  if (headers.length === 0 || headers.some((h) => !h)) {
    throw new Error(
      'Faltan encabezados o hay una columna sin nombre entre columnas con datos.'
    );
  }
  if (new Set(headers).size !== headers.length) {
    throw new Error('Hay encabezados repetidos.');
  }

  const headerSet = new Set(headers);
  const faltantes = required.filter((r) => !headerSet.has(r)).sort();
  if (faltantes.length > 0) {
    throw new Error(`Faltan columnas obligatorias: ${JSON.stringify(faltantes)}`);
  }

  const desconocidas = headers
    .filter((h) => !(h in properties) && !patternProps.some((pat) => new RegExp(pat).test(h)))
    .sort();
  if (desconocidas.length > 0) {
    throw new Error(`Columnas no reconocidas: ${JSON.stringify(desconocidas)}`);
  }

  const validate = getValidator();
  const filas: EntradaRuta[] = [];
  const ids = new Set<string>();

  for (const { lineNum, values } of records) {
    if (!values.some((v) => texto(v) !== null)) continue;
    if (values.slice(headers.length).some((v) => texto(v) !== null)) {
      throw new Error(
        `Fila ${lineNum}: hay datos sin encabezado; revisa el separador y las comillas.`
      );
    }

    const filaObj: Record<string, unknown> = {};
    for (const key of Object.keys(properties)) {
      filaObj[key] = null;
    }
    headers.forEach((h, idx) => {
      filaObj[h] = texto(values[idx]);
    });

    const fila = normalizarYValidarFila(filaObj, lineNum, validate);
    if (ids.has(fila.id_ruta)) {
      throw new Error(`Fila ${lineNum}: id_ruta duplicado '${fila.id_ruta}'.`);
    }
    ids.add(fila.id_ruta);
    filas.push(fila);
  }

  if (filas.length === 0) {
    throw new Error('La tabla no contiene registros de datos.');
  }
  return filas;
}

function normalizarYValidarFila(
  raw: Record<string, unknown>,
  lineNum: number | null,
  validate: ReturnType<Ajv2020['compile']>
): EntradaRuta {
  const prefix = lineNum !== null ? `Fila ${lineNum}: ` : '';
  const schema = leerSchemaEntrada();
  const properties = (schema.properties ?? {}) as Record<string, unknown>;
  const patternProps = Object.keys((schema.patternProperties ?? {}) as Record<string, unknown>);

  const fila: Record<string, unknown> = {};
  for (const key of Object.keys(properties)) {
    fila[key] = null;
  }

  for (const [k, v] of Object.entries(raw)) {
    if (k in properties || patternProps.some((pat) => new RegExp(pat).test(k))) {
      if (k === 'incluir_figuras') {
        fila[k] = v;
      } else if (k === 'horas_pedagogicas' || k === 'ejercicios_por_oa') {
        fila[k] = v;
      } else {
        fila[k] = texto(v);
      }
    } else if (v !== undefined) {
      throw new Error(`${prefix}Columna no reconocida: '${k}'.`);
    }
  }

  for (const campo of ['horas_pedagogicas', 'ejercicios_por_oa'] as const) {
    const val = fila[campo];
    if (val !== null && val !== undefined && val !== '') {
      const s = texto(val);
      if (s === null || !/^[0-9]+$/.test(s) || Number.parseInt(s, 10) < 1) {
        throw new Error(`${prefix}${campo} debe ser un entero positivo o estar vacío.`);
      }
      fila[campo] = Number.parseInt(s, 10);
    } else {
      fila[campo] = null;
    }
  }

  try {
    fila.incluir_figuras = interpretarFiguras(fila.incluir_figuras);
  } catch (err) {
    throw new Error(`${prefix}${(err as Error).message}`);
  }

  const valid = validate(fila);
  if (!valid && validate.errors && validate.errors.length > 0) {
    const err = validate.errors[0];
    const field = err.instancePath ? err.instancePath.replace(/^\//, '').replace(/\//g, '.') : '';
    throw new Error(`${prefix}${field ? `campo ${field}: ` : ''}${err.message ?? 'valor inválido'}`);
  }

  try {
    extraerObjetivos(fila, true);
  } catch (err) {
    throw new Error(`${prefix}${(err as Error).message}`);
  }

  return fila as EntradaRuta;
}

export function validarFilaEntrada(raw: Record<string, unknown>): EntradaRuta {
  return normalizarYValidarFila(raw, null, getValidator());
}

export async function leerEntradaBuffer(
  buffer: Buffer,
  filename: string,
  hoja = 'Rutas'
): Promise<EntradaRuta[]> {
  const ext = path.extname(filename).toLowerCase();
  if (ext === '.csv') {
    const { headers, records } = parseCsvBuffer(buffer);
    return validarTablaEntrada(headers, records);
  }
  if (ext === '.xlsx') {
    const { headers, records } = await parseXlsxBuffer(buffer, hoja);
    return validarTablaEntrada(headers, records);
  }
  throw new Error('La entrada debe ser .csv o .xlsx; no se admite .xls.');
}
