/** Adaptadores de JSON Schema para Structured Outputs en Anthropic y Google, más limpieza segura de texto JSON. */

function appendConstraintNote(node: Record<string, unknown>, notes: string[]): void {
  if (notes.length === 0) return;
  const suffix = `Restricciones: ${notes.join(', ')}.`;
  if (typeof node.description === 'string' && node.description.trim()) {
    node.description = `${node.description.trim()} ${suffix}`;
  } else {
    node.description = suffix;
  }
}

/**
 * Adapta un JSON Schema Draft 2020-12 para la Messages API de Anthropic (`output_config.format`):
 * - Elimina restricciones numéricas y de longitud/tamaño no soportadas (`minimum`, `maximum`,
 *   `exclusiveMinimum`, `exclusiveMaximum`, `multipleOf`, `maxItems`, `minLength`, `maxLength`).
 * - Conserva `minItems` solo si es `0` o `1`; si es `> 1`, lo baja a `1` y documenta el valor exacto.
 * - Traslada las restricciones eliminadas a `description` para que el modelo igual las respete.
 * - Garantiza `additionalProperties: false` en todos los nodos de tipo `object`.
 */
export function adaptSchemaForAnthropic(schema: Record<string, unknown>): Record<string, unknown> {
  const cloned = structuredClone(schema);

  function visit(node: unknown): void {
    if (Array.isArray(node)) {
      for (const item of node) visit(item);
      return;
    }
    if (!node || typeof node !== 'object') return;

    const obj = node as Record<string, unknown>;
    const notes: string[] = [];

    if (typeof obj.minimum === 'number') {
      notes.push(`mínimo ${obj.minimum}`);
      delete obj.minimum;
    }
    if (typeof obj.maximum === 'number') {
      notes.push(`máximo ${obj.maximum}`);
      delete obj.maximum;
    }
    if (typeof obj.exclusiveMinimum === 'number') {
      notes.push(`mayor estricto que ${obj.exclusiveMinimum}`);
      delete obj.exclusiveMinimum;
    }
    if (typeof obj.exclusiveMaximum === 'number') {
      notes.push(`menor estricto que ${obj.exclusiveMaximum}`);
      delete obj.exclusiveMaximum;
    }
    if (typeof obj.multipleOf === 'number') {
      notes.push(`múltiplo de ${obj.multipleOf}`);
      delete obj.multipleOf;
    }
    if (typeof obj.minLength === 'number') {
      notes.push(`longitud mínima ${obj.minLength}`);
      delete obj.minLength;
    }
    if (typeof obj.maxLength === 'number') {
      notes.push(`longitud máxima ${obj.maxLength}`);
      delete obj.maxLength;
    }
    if (typeof obj.minItems === 'number') {
      if (obj.minItems > 1) {
        notes.push(`al menos ${obj.minItems} elementos`);
        obj.minItems = 1;
      } else if (obj.minItems !== 0 && obj.minItems !== 1) {
        notes.push(`al menos ${obj.minItems} elementos`);
        delete obj.minItems;
      }
    }
    if (typeof obj.maxItems === 'number') {
      notes.push(`máximo ${obj.maxItems} elementos`);
      delete obj.maxItems;
    }

    const nodeType = obj.type;
    const isObjectType =
      nodeType === 'object' || (Array.isArray(nodeType) && nodeType.includes('object'));
    if (isObjectType) {
      obj.additionalProperties = false;
    }

    // Anthropic rejects description/extra sibling keys on $ref nodes
    if (typeof obj.$ref === 'string') {
      const ref = obj.$ref;
      for (const key of Object.keys(obj)) {
        if (key !== '$ref') delete obj[key];
      }
      obj.$ref = ref;
      return;
    }

    appendConstraintNote(obj, notes);

    for (const [key, value] of Object.entries(obj)) {
      if (key === 'properties' || key === '$defs' || key === 'definitions') {
        if (value && typeof value === 'object' && !Array.isArray(value)) {
          for (const child of Object.values(value as Record<string, unknown>)) {
            visit(child);
          }
        }
      } else if (key === 'items' || key === 'additionalProperties') {
        if (value && typeof value === 'object') visit(value);
      } else if (key === 'anyOf' || key === 'allOf' || key === 'oneOf' || key === 'prefixItems') {
        if (Array.isArray(value)) {
          for (const child of value) visit(child);
        }
      }
    }
  }

  visit(cloned);
  return cloned;
}

/**
 * Adapta un JSON Schema Draft 2020-12 para `responseJsonSchema` de Google Gemini:
 * - Elimina claves hermanas junto a `$ref`.
 * - Convierte `exclusiveMinimum` a `minimum` (+nota) y elimina `exclusiveMinimum`/`exclusiveMaximum`.
 * - Conserva `minimum`, `maximum`, `minItems`, `maxItems`, `additionalProperties`, `$defs`, `$ref`, `anyOf`, `type`, `enum`.
 * - Traslada `minLength`/`maxLength` a `description` (Gemini los ignora silenciosamente o puede rechazarlos).
 */
export function adaptSchemaForGoogle(schema: Record<string, unknown>): Record<string, unknown> {
  const cloned = structuredClone(schema);

  function visit(node: unknown): void {
    if (Array.isArray(node)) {
      for (const item of node) visit(item);
      return;
    }
    if (!node || typeof node !== 'object') return;

    const obj = node as Record<string, unknown>;

    if (typeof obj.$ref === 'string') {
      const ref = obj.$ref;
      for (const key of Object.keys(obj)) {
        if (key !== '$ref') delete obj[key];
      }
      obj.$ref = ref;
      return;
    }

    const notes: string[] = [];

    if (typeof obj.exclusiveMinimum === 'number') {
      const exMin = obj.exclusiveMinimum;
      notes.push(`estrictamente mayor que ${exMin}`);
      if (obj.minimum === undefined) {
        obj.minimum = exMin === 0 ? 0.0001 : exMin;
      }
      delete obj.exclusiveMinimum;
    }
    if (typeof obj.exclusiveMaximum === 'number') {
      const exMax = obj.exclusiveMaximum;
      notes.push(`estrictamente menor que ${exMax}`);
      if (obj.maximum === undefined) {
        obj.maximum = exMax;
      }
      delete obj.exclusiveMaximum;
    }
    if (typeof obj.minLength === 'number') {
      notes.push(`longitud mínima ${obj.minLength}`);
      delete obj.minLength;
    }
    if (typeof obj.maxLength === 'number') {
      notes.push(`longitud máxima ${obj.maxLength}`);
      delete obj.maxLength;
    }

    appendConstraintNote(obj, notes);

    for (const [key, value] of Object.entries(obj)) {
      if (key === 'properties' || key === '$defs' || key === 'definitions') {
        if (value && typeof value === 'object' && !Array.isArray(value)) {
          for (const child of Object.values(value as Record<string, unknown>)) {
            visit(child);
          }
        }
      } else if (key === 'items' || key === 'additionalProperties') {
        if (value && typeof value === 'object') visit(value);
      } else if (key === 'anyOf' || key === 'allOf' || key === 'oneOf' || key === 'prefixItems') {
        if (Array.isArray(value)) {
          for (const child of value) visit(child);
        }
      }
    }
  }

  visit(cloned);
  return cloned;
}

/** Limpia espacios y posibles bloques Markdown ```json ... ``` antes de parsear la salida. */
export function extractJsonText(raw: string): string {
  const trimmed = raw.trim();
  const fenced = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(trimmed);
  if (fenced) {
    return fenced[1].trim();
  }
  return trimmed;
}
