/** Validación estructural y de referencias. No certifica calidad pedagógica. */
import Ajv2020 from 'ajv/dist/2020';
import { validarFiguras } from './figures/validate';
import { extraerObjetivos } from './objetivos';
import {
  ETAPAS,
  TIPOS_FIGURA,
  type ContenidoRuta,
  type EntradaRuta,
  type OrigenDefiniciones,
  type ValidationResult,
} from './types';

export const CAMPOS_PROPONIBLES = ['titulo', 'producto', 'horas_pedagogicas'] as const;

const FIGURA_SET = new Set<string>(TIPOS_FIGURA);

function contarFiguras(nodo: unknown): number {
  if (Array.isArray(nodo)) {
    return nodo.reduce((acc, v) => acc + contarFiguras(v), 0);
  }
  if (nodo && typeof nodo === 'object') {
    const obj = nodo as Record<string, unknown>;
    const own = typeof obj.tipo === 'string' && FIGURA_SET.has(obj.tipo) ? 1 : 0;
    return own + Object.values(obj).reduce<number>((acc, v) => acc + contarFiguras(v), 0);
  }
  return 0;
}

export function origenDefiniciones(fila: EntradaRuta): OrigenDefiniciones {
  return {
    titulo: fila.titulo ? 'aportado' : 'propuesto_por_modelo',
    producto: fila.producto ? 'aportado' : 'propuesto_por_modelo',
    horas_pedagogicas:
      fila.horas_pedagogicas !== null && fila.horas_pedagogicas !== undefined
        ? 'aportado'
        : 'propuesto_por_modelo',
  };
}

export function validarContenido(
  ruta: ContenidoRuta,
  schema: Record<string, unknown>,
  fila: EntradaRuta
): ValidationResult {
  const ajv = new Ajv2020({ strict: false, allErrors: true });
  const validate = ajv.compile(schema);
  if (!validate(ruta)) {
    const err = validate.errors?.[0];
    const pathStr = err?.instancePath || '/';
    throw new Error(
      `El contenido no cumple el schema en ${pathStr}: ${err?.message ?? 'estructura inválida'}.`
    );
  }

  validarFiguras(ruta, Boolean(fila.incluir_figuras));

  const definiciones = ruta.definiciones;
  for (const campo of CAMPOS_PROPONIBLES) {
    const original = fila[campo];
    if (original !== null && original !== undefined && original !== '') {
      if (definiciones[campo] !== original) {
        throw new Error(
          `El modelo modificó el dato aportado '${campo}'. No se exportará como válido.`
        );
      }
    }
  }

  const objetivos = new Set(extraerObjetivos(fila).map((oa) => oa.id));
  const actividades = new Set<string>();
  const items = new Map<string, string>();
  const ejerciciosOa = new Map<string, number>();
  let minutos = 0;

  ETAPAS.forEach(([key], idxZero) => {
    const i = idxZero + 1;
    const etapa = ruta[key];
    minutos += etapa.tiempo_minutos;

    etapa.actividades.forEach((act, actIdxZero) => {
      const j = actIdxZero + 1;
      const esperado = `${i}.${j}`;
      if (act.id !== esperado) {
        throw new Error(`ID de actividad incorrecto: se esperaba ${esperado}.`);
      }
      actividades.add(esperado);

      const contadores = { e: 0, p: 0 };
      for (const bloque of act.contenido) {
        if (bloque.tipo === 'serie_ejercicios') {
          for (const item of bloque.ejercicios) {
            contadores.e += 1;
            const itemEsperado = `${esperado}-e${contadores.e}`;
            if (item.id !== itemEsperado || items.has(item.id)) {
              throw new Error(`ID de ítem incorrecto: se esperaba ${itemEsperado}.`);
            }
            items.set(item.id, esperado);
            const oa = item.oa_principal;
            if (oa !== null && !objetivos.has(oa)) {
              throw new Error(`OA inexistente en ${itemEsperado}: ${oa}.`);
            }
            if (key === 'etapa_3') {
              if (oa === null) {
                throw new Error(`Falta OA principal en ${itemEsperado}.`);
              }
              ejerciciosOa.set(oa, (ejerciciosOa.get(oa) ?? 0) + 1);
            }
          }
        } else if (bloque.tipo === 'preguntas') {
          for (const item of bloque.items) {
            contadores.p += 1;
            const itemEsperado = `${esperado}-p${contadores.p}`;
            if (item.id !== itemEsperado || items.has(item.id)) {
              throw new Error(`ID de ítem incorrecto: se esperaba ${itemEsperado}.`);
            }
            items.set(item.id, esperado);
          }
        }
      }
    });
  });

  const esperadoMin = definiciones.horas_pedagogicas * 45;
  if (minutos !== esperadoMin) {
    throw new Error(
      `Tiempos incoherentes: ${minutos} minutos frente a ${esperadoMin} esperados.`
    );
  }

  if (ruta.revision_docente) {
    const soluciones = new Set<string>();
    const resueltos = new Set<string>();
    const generales = new Set<string>();

    for (const sol of ruta.revision_docente.solucionario) {
      const actId = sol.actividad_id;
      const itemId = sol.item_id;
      const clave = `${actId}::${itemId ?? 'NONE'}`;
      if (!actividades.has(actId)) {
        throw new Error(`El solucionario cita una actividad inexistente: ${actId}.`);
      }
      if (soluciones.has(clave)) {
        throw new Error(`Solución duplicada: (${actId}, ${itemId}).`);
      }
      soluciones.add(clave);
      if (itemId === null) {
        generales.add(actId);
      } else if (items.get(itemId) !== actId) {
        throw new Error(`El ítem ${itemId} no pertenece a la actividad ${actId}.`);
      } else {
        resueltos.add(itemId);
      }
    }

    const faltantesItems = Array.from(items.keys())
      .filter((k) => !resueltos.has(k))
      .sort();
    if (faltantesItems.length > 0) {
      throw new Error(
        `Faltan soluciones para los ítems: ${JSON.stringify(faltantesItems)}.`
      );
    }

    const actividadesConItems = new Set(items.values());
    const sinItems = Array.from(actividades).filter((a) => !actividadesConItems.has(a));
    const faltantesAct = sinItems.filter((a) => !generales.has(a)).sort();
    if (faltantesAct.length > 0) {
      throw new Error(
        `Faltan orientaciones para actividades sin ítems: ${JSON.stringify(faltantesAct)}.`
      );
    }

    const cubiertos = new Set<string>();
    for (const cob of ruta.revision_docente.cobertura_oa) {
      if (!objetivos.has(cob.oa_id)) {
        throw new Error(`La cobertura cita un objetivo inexistente: ${cob.oa_id}.`);
      }
      cubiertos.add(cob.oa_id);
      const invalidas = cob.actividades.filter((a) => !actividades.has(a));
      if (invalidas.length > 0) {
        throw new Error('La matriz de cobertura cita actividades que no existen.');
      }
    }
    const faltantesOa = Array.from(objetivos)
      .filter((o) => !cubiertos.has(o))
      .sort();
    if (faltantesOa.length > 0) {
      throw new Error(
        `Faltan objetivos en la matriz de cobertura: ${JSON.stringify(faltantesOa)}`
      );
    }
  }

  function recorrer(nodo: unknown): void {
    if (Array.isArray(nodo)) {
      for (const v of nodo) recorrer(v);
      return;
    }
    if (nodo && typeof nodo === 'object') {
      const obj = nodo as Record<string, unknown>;
      const tipo = obj.tipo;
      if (tipo === 'tabla') {
        const enc = obj.encabezados as string[];
        const filas = obj.filas as string[][];
        if (enc.length > 5 || filas.some((f) => f.length !== enc.length)) {
          throw new Error('Tabla con columnas inconsistentes o más de cinco columnas.');
        }
      }
      if (tipo === 'cuadricula') {
        const c = obj as { celdas_sombreadas: number; filas: number; columnas: number };
        if (c.celdas_sombreadas > c.filas * c.columnas) {
          throw new Error('Cuadrícula con más celdas sombreadas que celdas existentes.');
        }
      }
      for (const [campo, v] of Object.entries(obj)) {
        if (tipo === 'ecuacion' && campo === 'explicacion' && v === '') {
          continue;
        }
        if (tipo === 'tabla' && campo === 'filas' && Array.isArray(v)) {
          for (const filaTabla of v) {
            if (Array.isArray(filaTabla)) {
              for (const celda of filaTabla) {
                if (celda !== '') recorrer(celda);
              }
            }
          }
          continue;
        }
        recorrer(v);
      }
      return;
    }
    if (typeof nodo === 'string' && !nodo.trim()) {
      throw new Error('Hay un campo de texto vacío en la respuesta.');
    }
  }

  recorrer(ruta);

  const avisos: string[] = [];
  let figurasPorEtapa: Record<string, number> | null = null;
  if (fila.incluir_figuras) {
    figurasPorEtapa = {};
    for (const [key] of ETAPAS) {
      figurasPorEtapa[key] = contarFiguras(ruta[key]);
    }
    if (figurasPorEtapa.etapa_3 === 0) {
      avisos.push(
        'La Etapa 3 no incluye figuras. Revisa si las tareas necesitan información visual.'
      );
    }
  }

  const ejerciciosPorOa: Record<string, number> = {};
  for (const oa of Array.from(objetivos).sort()) {
    ejerciciosPorOa[oa] = ejerciciosOa.get(oa) ?? 0;
  }

  const solicitado = fila.ejercicios_por_oa;
  if (solicitado !== null && solicitado !== undefined) {
    const diferencias: Record<string, number> = {};
    for (const [oa, cant] of Object.entries(ejerciciosPorOa)) {
      if (cant !== solicitado) {
        diferencias[oa] = cant;
      }
    }
    if (Object.keys(diferencias).length > 0) {
      avisos.push(
        `Se solicitaron ${solicitado} ejercicios por OA en Etapa 3; cantidades obtenidas diferentes: ${JSON.stringify(diferencias)}.`
      );
    }
  }

  return {
    minutosTotales: minutos,
    figurasPorEtapa,
    ejerciciosPorOa,
    avisos,
  };
}
