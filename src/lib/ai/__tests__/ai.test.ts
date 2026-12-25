import { describe, expect, it } from 'vitest';
import {
  AI_PROVIDERS,
  AI_PROVIDER_LIST,
  isValidProvider,
  maskApiKey,
} from '@/lib/ai/catalog';
import {
  adaptSchemaForAnthropic,
  adaptSchemaForGoogle,
  extractJsonText,
} from '@/lib/ai/schema-adapters';
import { cargarSchema } from '@/lib/engine/prompts';

function collectKeys(node: unknown, out = new Set<string>()): Set<string> {
  if (Array.isArray(node)) {
    for (const item of node) collectKeys(item, out);
    return out;
  }
  if (node && typeof node === 'object') {
    for (const [k, v] of Object.entries(node as Record<string, unknown>)) {
      out.add(k);
      collectKeys(v, out);
    }
  }
  return out;
}

describe('AI catalog and masking', () => {
  it('defines SOTA providers and models including default models in each list', () => {
    expect(AI_PROVIDER_LIST.map((p) => p.id)).toEqual(['openai', 'anthropic', 'google']);
    for (const prov of AI_PROVIDER_LIST) {
      expect(isValidProvider(prov.id)).toBe(true);
      expect(prov.models.some((m) => m.id === prov.defaultModel)).toBe(true);
      expect(prov.models.length).toBeGreaterThanOrEqual(4);
    }
    expect(AI_PROVIDERS.openai.defaultModel).toBe('gpt-6.2-sol');
    expect(AI_PROVIDERS.anthropic.defaultModel).toBe('claude-sonnet-5-6');
    expect(AI_PROVIDERS.google.defaultModel).toBe('gemini-helium');
    expect(isValidProvider('unknown')).toBe(false);
  });

  it('masks API keys safely without revealing secret bodies', () => {
    expect(maskApiKey('sk-proj-1234567890abcdefghijklmnop9876')).toBe('sk-proj-…9876');
    expect(maskApiKey('sk-ant-api03-abcdef1234567890XYZ1')).toBe('sk-ant-api03-…XYZ1');
    expect(maskApiKey('AIzaSyA1234567890exampleABCD')).toBe('AIza…ABCD');
    expect(maskApiKey('shortkey')).toBe('••••');
    const masked = maskApiKey('sk-proj-supersecretbody1234567890end9');
    expect(masked).not.toContain('supersecretbody');
    expect(masked).toContain('end9');
  });
});

describe('JSON Schema provider adapters', () => {
  it('adapts full compiled route schema for Anthropic without mutating original', () => {
    const original = cargarSchema({ incluirRevisionDocente: true, incluirFiguras: true });
    const snapshot = JSON.stringify(original);

    const adapted = adaptSchemaForAnthropic(original);
    expect(JSON.stringify(original)).toBe(snapshot);

    const keys = collectKeys(adapted);
    for (const forbidden of [
      'minimum',
      'maximum',
      'exclusiveMinimum',
      'exclusiveMaximum',
      'multipleOf',
      'maxItems',
      'minLength',
      'maxLength',
    ]) {
      expect(keys.has(forbidden)).toBe(false);
    }

    // Check every minItems value is 0 or 1, and every object has additionalProperties: false, and $ref has no siblings
    function verifyNode(node: unknown): void {
      if (Array.isArray(node)) {
        for (const item of node) verifyNode(item);
        return;
      }
      if (!node || typeof node !== 'object') return;
      const obj = node as Record<string, unknown>;
      if (obj.minItems !== undefined) {
        expect(obj.minItems === 0 || obj.minItems === 1).toBe(true);
      }
      if (obj.type === 'object') {
        expect(obj.additionalProperties).toBe(false);
      }
      if (typeof obj.$ref === 'string') {
        expect(Object.keys(obj)).toEqual(['$ref']);
      }
      for (const v of Object.values(obj)) verifyNode(v);
    }
    verifyNode(adapted);

    // Check constraint hint preserved in description (rubrica had minItems: 3, maxItems: 6)
    const rubrica = (adapted.properties as Record<string, Record<string, unknown>>).rubrica;
    expect(rubrica.minItems).toBe(1);
    expect(String(rubrica.description)).toContain('al menos 3 elementos');
    expect(String(rubrica.description)).toContain('máximo 6 elementos');
  });

  it('adapts full compiled route schema for Google Gemini without mutating original', () => {
    const original = cargarSchema({ incluirRevisionDocente: true, incluirFiguras: true });
    const snapshot = JSON.stringify(original);

    const adapted = adaptSchemaForGoogle(original);
    expect(JSON.stringify(original)).toBe(snapshot);

    const keys = collectKeys(adapted);
    expect(keys.has('exclusiveMinimum')).toBe(false);
    expect(keys.has('exclusiveMaximum')).toBe(false);
    expect(keys.has('minLength')).toBe(false);
    expect(keys.has('maxLength')).toBe(false);
    expect(keys.has('minimum')).toBe(true);
    expect(keys.has('maximum')).toBe(true);

    function verifyRefs(node: unknown): void {
      if (Array.isArray(node)) {
        for (const item of node) verifyRefs(item);
        return;
      }
      if (!node || typeof node !== 'object') return;
      const obj = node as Record<string, unknown>;
      if (typeof obj.$ref === 'string') {
        expect(Object.keys(obj)).toEqual(['$ref']);
      }
      for (const v of Object.values(obj)) verifyRefs(v);
    }
    verifyRefs(adapted);
  });

  it('unwraps fenced JSON safely in extractJsonText', () => {
    expect(extractJsonText('  {"ok":true}  ')).toBe('{"ok":true}');
    expect(extractJsonText('```json\n{"ok":true}\n```')).toBe('{"ok":true}');
    expect(extractJsonText('```\n{"ok":true}\n```')).toBe('{"ok":true}');
  });
});
