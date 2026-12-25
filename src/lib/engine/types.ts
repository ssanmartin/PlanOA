export interface EntradaRuta {
  id_ruta: string;
  asignatura: string;
  curso: string;
  oa_texto: string | null;
  oa_codigo: string | null;
  producto: string | null;
  contexto: string | null;
  recursos_disponibles: string | null;
  horas_pedagogicas: number | null;
  ejercicios_por_oa: number | null;
  incluir_figuras: boolean;
  [extraOaKey: string]: string | number | boolean | null | undefined;
}

export interface ObjetivoEntrada {
  id: string;
  codigo: string | null;
  texto: string;
}

export interface UnidadCurricular {
  numero: number;
  nombre: string;
  oa_numeros: number[];
  horas_pedagogicas_unidad: number;
  paginas_programa: number[];
  paginas_horas: number[];
  observaciones: string[];
  seccion?: string;
}

export interface ObjetivoCurricular {
  texto: string;
  paginas_bases: number[];
  unidades: number[];
  paginas_programa: number[];
  cotejo?: string;
}

export interface CursoCurricular {
  asignatura: string;
  curso: string;
  prefijo: string;
  programa_id: string;
  base_id: string;
  unidades: UnidadCurricular[];
  objetivos: Record<string, ObjetivoCurricular>;
  paginas_orientaciones: number[];
  paginas_transversales: number[];
}

export interface DocumentoCurricular {
  titulo: string;
  url: string;
  edicion: string;
  sha256_pdf: string;
  paginas: number;
  archivo_paginas: string;
  sha256_paginas: string;
  observaciones: string[];
}

export interface IndiceCurricular {
  version: number;
  fecha: string;
  documentos: Record<string, DocumentoCurricular>;
  cursos: Record<string, CursoCurricular>;
}

export interface IndicadorCurricular {
  id: number;
  objective_id: number;
  external_oa_id: string;
  indicator_number: number;
  texto: string;
  alcance: 'objective' | 'mixed' | 'unit';
  fuente_indicadores: string;
}

export interface CursoCatalogo {
  id: string;
  asignatura: string;
  curso: string;
  prefijo: string | null;
  ciclo: 'Básica' | 'Media';
  plan: 'plan_comun' | 'plan_diferenciado_hc';
  curso_orden: number;
  tiene_programa_pdf: boolean;
  programa_id: string | null;
  base_id: string | null;
  paginas_orientaciones?: number[];
  paginas_transversales?: number[];
  unidades: UnidadCurricular[];
}

export interface ObjetivoCatalogo {
  id: number;
  course_id: string;
  external_oa_id: string | null;
  oa_number: number | null;
  oa_code: string;
  texto: string;
  eje_nucleo: string | null;
  tipo_objetivo: 'conocimiento' | 'habilidad' | 'actitud';
  estado_curricular: 'vigente' | 'propuesta';
  fuente_oa: string | null;
  oa_sort_order: number;
  unidades: number[];
  paginas_bases: number[];
  indicadores?: IndicadorCurricular[];
  indicadores_count?: number;
}

export interface FuenteCurricularMetadatos {
  id: string;
  titulo: string;
  url: string;
  edicion: string;
  sha256_pdf: string | null;
  sha256_texto: string;
  paginas: number[];
  fecha_repositorio: string;
  unidades_referencia?: UnidadCurricular[];
  objetivos_seleccionados?: Array<Partial<ObjetivoCurricular> & { codigo: string; texto: string; external_oa_id?: string | null; eje_nucleo?: string | null; tipo_objetivo?: string; estado_curricular?: string; fuente_oa?: string | null }>;
}

export interface FuenteCurricularCompleta extends FuenteCurricularMetadatos {
  texto: string;
}

export interface BloqueTexto {
  tipo: 'texto';
  texto: string;
}

export interface BloqueEcuacion {
  tipo: 'ecuacion';
  latex: string;
  explicacion: string;
}

export interface BloqueTabla {
  tipo: 'tabla';
  encabezados: string[];
  filas: string[][];
}

export interface BloqueCuadricula {
  tipo: 'cuadricula';
  columnas: number;
  filas: number;
  celdas_sombreadas: number;
  pie: string;
}

export interface EjeGrafico {
  etiqueta: string;
  minimo: number;
  maximo: number;
  paso: number;
}

export interface RectaGrafico {
  id: string;
  a: number;
  b: number;
  c: number;
}

export interface PuntoGrafico {
  x: number;
  y: number;
  etiqueta: string;
  rectas: string[];
}

export interface BloqueGraficoCartesiano {
  tipo: 'grafico_cartesiano';
  titulo: string;
  eje_x: EjeGrafico;
  eje_y: EjeGrafico;
  rectas: RectaGrafico[];
  puntos: PuntoGrafico[];
  pie: string;
  descripcion: string;
  mostrar_ecuaciones: boolean;
}

export interface BloqueDiagrama {
  tipo: 'diagrama';
  titulo: string;
  disposicion: 'secuencia' | 'ciclo';
  pasos: string[];
  pie: string;
  descripcion: string;
}

export interface PuntoGeometrico {
  id: string;
  x: number;
  y: number;
  etiqueta: string | null;
}

export interface PoligonoGeometrico {
  vertices: string[];
  relleno: 'ninguno' | 'gris' | 'blanco';
}

export interface CirculoGeometrico {
  centro: string;
  radio: number;
  relleno: 'ninguno' | 'gris' | 'blanco';
}

export interface SegmentoGeometrico {
  inicio: string;
  fin: string;
  estilo: 'continuo' | 'discontinuo';
  etiqueta: string | null;
  mostrar_longitud: boolean;
}

export interface AnguloGeometrico {
  inicio: string;
  vertice: string;
  fin: string;
  sentido: 'horario' | 'antihorario';
  etiqueta: string | null;
  mostrar_medida: boolean;
}

export interface BloqueFiguraGeometrica {
  tipo: 'figura_geometrica';
  titulo: string;
  unidad: string;
  puntos: PuntoGeometrico[];
  poligonos: PoligonoGeometrico[];
  circulos: CirculoGeometrico[];
  segmentos: SegmentoGeometrico[];
  angulos: AnguloGeometrico[];
  pie: string;
  descripcion: string;
}

export interface PlatilloBalanza {
  cajas: number;
  fichas: number;
}

export interface BloqueBalanza {
  tipo: 'balanza';
  titulo: string;
  izquierda: PlatilloBalanza;
  derecha: PlatilloBalanza;
  pie: string;
  descripcion: string;
}

export type FiguraBloque =
  | BloqueGraficoCartesiano
  | BloqueDiagrama
  | BloqueFiguraGeometrica
  | BloqueBalanza;

export type BloqueContenido =
  | BloqueTexto
  | BloqueEcuacion
  | BloqueTabla
  | BloqueCuadricula
  | FiguraBloque;

export interface ItemEjercicio {
  id: string;
  oa_principal: string | null;
  contenido: BloqueContenido[];
  lineas_respuesta: number;
}

export interface BloqueSerieEjercicios {
  tipo: 'serie_ejercicios';
  consigna: string;
  ejercicios: ItemEjercicio[];
  apoyo_visual: BloqueContenido[];
}

export interface ItemPregunta {
  id: string;
  contenido: BloqueContenido[];
  lineas_respuesta: number;
}

export interface BloquePreguntas {
  tipo: 'preguntas';
  introduccion: string | null;
  items: ItemPregunta[];
}

export type BloqueActividad =
  | BloqueContenido
  | BloqueSerieEjercicios
  | BloquePreguntas;

export interface Actividad {
  id: string;
  titulo: string;
  contenido: BloqueActividad[];
}

export interface EtapaContenido {
  introduccion: string;
  actividades: Actividad[];
  cierre: BloqueContenido[];
  tiempo_minutos: number;
}

export interface CriterioRubrica {
  criterio: string;
  por_lograr: string;
  inicial: string;
  logrado: string;
  excelencia: string;
}

export interface Anexo {
  titulo: string;
  contenido: BloqueContenido[];
}

export interface CoberturaOA {
  oa_id: string;
  componente_oa: string;
  actividades: string[];
  evidencia: string;
}

export interface Solucion {
  actividad_id: string;
  item_id: string | null;
  orientacion: string;
  desarrollo: BloqueContenido[];
}

export interface RevisionDocente {
  cobertura_oa: CoberturaOA[];
  solucionario: Solucion[];
  alertas: string[];
}

export interface DefinicionesRuta {
  titulo: string;
  producto: string;
  horas_pedagogicas: number;
}

export interface ContenidoRuta {
  definiciones: DefinicionesRuta;
  materiales: string[];
  etapa_1: EtapaContenido;
  etapa_2: EtapaContenido;
  etapa_3: EtapaContenido;
  etapa_4: EtapaContenido;
  rubrica: CriterioRubrica[];
  anexos: Anexo[];
  revision_docente?: RevisionDocente;
}

export type OrigenCampo = 'aportado' | 'propuesto_por_modelo';

export interface OrigenDefiniciones {
  titulo: OrigenCampo;
  producto: OrigenCampo;
  horas_pedagogicas: OrigenCampo;
}

export type AIProviderId = 'openai' | 'anthropic' | 'google';

export interface GeneracionInfo {
  fecha: string;
  proveedor?: AIProviderId;
  modelo: string;
  modo?: string;
  fuentes_curriculares?: FuenteCurricularMetadatos[];
  response_id?: string | null;
  minutos_totales: number;
  incluir_revision_docente: boolean;
  incluir_figuras: boolean;
}

export interface PaqueteRuta {
  version: string;
  entrada: EntradaRuta;
  objetivos_aprendizaje: ObjetivoEntrada[];
  origen_definiciones: OrigenDefiniciones;
  generacion: GeneracionInfo;
  contenido: ContenidoRuta;
}

export interface ValidationResult {
  minutosTotales: number;
  figurasPorEtapa: Record<string, number> | null;
  ejerciciosPorOa: Record<string, number>;
  avisos: string[];
}

export interface ConfiguracionPlanOA {
  version: string;
  proveedor?: AIProviderId;
  modelo: string;
  archivo_entrada: string;
  hoja_excel: string;
  max_output_tokens: number;
  timeout_segundos: number;
  zona_horaria: string;
  incluir_revision_docente?: boolean;
  curriculo: {
    indice: string;
    max_caracteres_total: number;
  };
}

export interface LearningRouteRow {
  id: string;
  user_id: string;
  batch_id: string | null;
  id_ruta: string;
  asignatura: string;
  curso: string;
  titulo: string | null;
  estado: 'borrador' | 'validado' | 'preparado' | 'generando' | 'completado' | 'error';
  incluir_figuras: boolean;
  incluir_revision_docente: boolean;
  proveedor?: AIProviderId;
  modelo: string | null;
  version: string;
  entrada: EntradaRuta;
  entrada_original: Record<string, unknown> | null;
  objetivos_aprendizaje: ObjetivoEntrada[];
  origen_definiciones: OrigenDefiniciones | null;
  fuentes_curriculares: FuenteCurricularMetadatos[] | null;
  solicitud: Record<string, unknown> | null;
  contenido: ContenidoRuta | null;
  paquete_completo: PaqueteRuta | null;
  generacion: GeneracionInfo | null;
  metricas: Record<string, unknown> | null;
  validacion_avisos: string[];
  error_detalle: string | null;
  minutos_totales: number | null;
  es_demo: boolean;
  created_at: string;
  updated_at: string;
}

export const ETAPAS = [
  ['etapa_1', 'Objetivo y aprendizajes previos'],
  ['etapa_2', 'Investigación'],
  ['etapa_3', 'Ejercitación'],
  ['etapa_4', 'Producto'],
] as const;

export type EtapaKey = (typeof ETAPAS)[number][0];

export const TIPOS_FIGURA = [
  'grafico_cartesiano',
  'diagrama',
  'figura_geometrica',
  'balanza',
] as const;

export const AVAILABLE_MODELS = [
  { id: 'gpt-6.3-astra', label: 'GPT-6.3 Astra (Flagship)' },
  { id: 'gpt-6.2-sol', label: 'GPT-6.2 Sol (Recomendado)' },
  { id: 'gpt-6.1-terra', label: 'GPT-6.1 Terra (Rápido)' },
  { id: 'gpt-6-luna', label: 'GPT-6 Luna (Económico)' },
  { id: 'gpt-5.4', label: 'GPT-5.4 (Generación anterior)' },
] as const;
