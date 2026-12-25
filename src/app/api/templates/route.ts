import fs from 'node:fs';
import path from 'node:path';
import { type NextRequest } from 'next/server';
import { getDataDir } from '@/lib/engine/config';

export async function GET(request: NextRequest) {
  const formato = new URL(request.url).searchParams.get('formato') === 'xlsx' ? 'xlsx' : 'csv';
  const filename = formato === 'xlsx' ? 'rutas.xlsx' : 'rutas.csv';
  const filePath = path.join(getDataDir(), 'datos', filename);
  const content = fs.readFileSync(filePath);

  return new Response(new Uint8Array(content), {
    headers: {
      'Content-Type':
        formato === 'xlsx'
          ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
          : 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="plantilla_${filename}"`,
    },
  });
}
