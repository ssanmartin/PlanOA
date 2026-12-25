/** Opciones de la planilla compartidas por generación y exportación. */

export function interpretarFiguras(valor: unknown): boolean {
  if (valor === null || valor === undefined) {
    return false;
  }
  if (typeof valor === 'string' && !valor.trim()) {
    return false;
  }
  if (typeof valor === 'boolean') {
    return valor;
  }
  const texto = String(valor).trim().toLocaleLowerCase('es-CL');
  if (texto === 'sí' || texto === 'si' || texto === 'true' || texto === 'verdadero' || texto === '1') {
    return true;
  }
  if (texto === 'no' || texto === 'false' || texto === 'falso' || texto === '0') {
    return false;
  }
  throw new Error('incluir_figuras debe ser SI o NO (vacío equivale a NO).');
}
