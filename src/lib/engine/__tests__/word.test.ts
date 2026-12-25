import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import { crearPaqueteDemo } from '../demo';
import { generarWordDocente, generarWordEstudiante, nombreArchivo } from '../word/export';

describe('word export (.docx)', () => {
  it('generates Student and Teacher .docx with native OMML math and PNG figures', async () => {
    const demo = crearPaqueteDemo();
    expect(nombreArchivo(demo)).toContain('DEMO-1M-OA03');

    const studentBuf = await generarWordEstudiante(demo);
    const teacherBuf = await generarWordDocente(demo);

    expect(studentBuf.length).toBeGreaterThan(10000);
    expect(teacherBuf.length).toBeGreaterThan(10000);

    const sZip = await JSZip.loadAsync(studentBuf);
    const sXml = await sZip.file('word/document.xml')!.async('string');

    // Verify native Word OMML elements (fraction, square root, overbar, superscript)
    expect(sXml).toContain('<m:oMathPara');
    expect(sXml).toContain('<m:oMath');
    expect(sXml).toContain('<m:f>');
    expect(sXml).toContain('<m:rad>');
    expect(sXml).toContain('<m:bar>');
    expect(sXml).toContain('<m:sSup>');
    // Verify teacher review pause and rubric table
    expect(sXml).toContain('Revisa tu trabajo con tu docente');
    expect(sXml).toContain('Rúbrica del producto');

    // Verify word/media contains non-empty PNG files for all 5 visual block types (plus Etapa 3 apoyo visual cuadricula = 6 images)
    const mediaFiles = Object.keys(sZip.files).filter((k) => k.startsWith('word/media/') && k.endsWith('.png'));
    expect(mediaFiles.length).toBeGreaterThanOrEqual(5);
    for (const file of mediaFiles) {
      const data = await sZip.file(file)!.async('nodebuffer');
      expect(data.length).toBeGreaterThan(500);
      expect(data.subarray(0, 4).toString('hex')).toBe('89504e47');
    }

    const tZip = await JSZip.loadAsync(teacherBuf);
    const tXml = await tZip.file('word/document.xml')!.async('string');
    expect(tXml).toContain('Revisión docente de la ruta de aprendizaje');
    expect(tXml).toContain('Solucionario y retroalimentación');
    expect(tXml).toContain('<m:oMathPara');
  });
});
