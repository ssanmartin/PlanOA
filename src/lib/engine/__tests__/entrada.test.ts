import fs from 'node:fs';
import path from 'node:path';
import ExcelJS from 'exceljs';
import { describe, expect, it } from 'vitest';
import { leerEntradaBuffer, parseCsvBuffer, validarTablaEntrada } from '../entrada';
import { extraerObjetivos } from '../objetivos';
import { interpretarFiguras } from '../opciones';

const DATA_DIR = path.resolve(process.cwd(), 'data/datos');

describe('opciones, objetivos y entrada', () => {
  it('interprets incluir_figuras values faithfully', () => {
    expect(interpretarFiguras(undefined)).toBe(false);
    expect(interpretarFiguras('')).toBe(false);
    expect(interpretarFiguras('NO')).toBe(false);
    expect(interpretarFiguras('false')).toBe(false);
    expect(interpretarFiguras('SI')).toBe(true);
    expect(interpretarFiguras('sí')).toBe(true);
    expect(interpretarFiguras('1')).toBe(true);
    expect(interpretarFiguras(true)).toBe(true);
    expect(() => interpretarFiguras('talvez')).toThrow();
  });

  it('extracts multiple numbered OAs and rejects pipes/duplicates', () => {
    const oas = extraerObjetivos(
      { oa_codigo: 'MA1M OA 03', oa_texto: '', oa_codigo_2: 'MA1M OA 04', oa_texto_2: '' },
      true
    );
    expect(oas).toHaveLength(2);
    expect(oas[1].id).toBe('oa_2');
    expect(() => extraerObjetivos({ oa_codigo: 'OA 01|OA 02', oa_texto: '' }, true)).toThrow();
    expect(() =>
      extraerObjetivos({ oa_codigo: 'OA 03', oa_texto: '', oa_codigo_2: 'oa  03', oa_texto_2: '' }, true)
    ).toThrow(/duplicado/i);
  });

  it('parses reference rutas.csv and rutas.xlsx identically', async () => {
    const csvBuf = fs.readFileSync(path.join(DATA_DIR, 'rutas.csv'));
    const xlsxBuf = fs.readFileSync(path.join(DATA_DIR, 'rutas.xlsx'));
    const fromCsv = await leerEntradaBuffer(csvBuf, 'rutas.csv');
    const fromXlsx = await leerEntradaBuffer(xlsxBuf, 'rutas.xlsx', 'Rutas');
    expect(fromCsv).toEqual(fromXlsx);
    expect(fromCsv[0].id_ruta).toBe('001');
  });

  it('sniffs semicolon delimiter and rejects duplicate id_ruta', () => {
    const csv = Buffer.from(
      '\uFEFFid_ruta;asignatura;curso;oa_codigo;incluir_figuras\n01;Historia;7° básico;OA 01;SI\n',
      'utf-8'
    );
    const { headers, records } = parseCsvBuffer(csv);
    const rows = validarTablaEntrada(headers, records);
    expect(rows[0].incluir_figuras).toBe(true);

    const dup = Buffer.from(
      'id_ruta,asignatura,curso,oa_codigo\n01,Historia,7° básico,OA 01\n01,Historia,7° básico,OA 02\n',
      'utf-8'
    );
    const p2 = parseCsvBuffer(dup);
    expect(() => validarTablaEntrada(p2.headers, p2.records)).toThrow(/duplicado/);
  });

  it('rejects formula cells in XLSX', async () => {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('Rutas');
    ws.addRow(['id_ruta', 'asignatura', 'curso', 'oa_codigo']);
    ws.addRow(['01', 'Matemática', '1° medio', { formula: '"OA 03"' }]);
    const buf = Buffer.from(await wb.xlsx.writeBuffer());
    await expect(leerEntradaBuffer(buf, 'test.xlsx', 'Rutas')).rejects.toThrow(/fórmulas/);
  });
});
