/** Ruta de demostración completa v1.7.0 (MA1M OA 03, 4 horas pedagógicas = 180 min) con los 5 bloques visuales y ecuaciones LaTeX. */
import type { ContenidoRuta, EntradaRuta, PaqueteRuta } from './types';

const OA_03_TEXTO =
  'Desarrollar los productos notables de manera concreta, pictórica y simbólica:\n• Transformando productos en sumas y viceversa.\n• Aplicándolos a situaciones concretas.\n• Completando el cuadrado del binomio.\n• Utilizándolos en la reducción y desarrollo de expresiones algebraicas.';

export function crearPaqueteDemo(idRuta = 'DEMO-1M-OA03'): PaqueteRuta {
  const entrada: EntradaRuta = {
    id_ruta: idRuta,
    asignatura: 'Matemática',
    curso: '1° medio',
    oa_codigo: 'MA1M OA 03',
    oa_texto: OA_03_TEXTO,
    producto: 'Lámina explicativa y desafío geométrico resuelto sobre el cuadrado del binomio.',
    contexto:
      'Curso de 1° medio en fase de transición desde la multiplicación de polinomios hacia la factorización algebraica.',
    recursos_disponibles:
      'Cuaderno, papel cuadriculado, regla, lápices de colores. Acceso a internet no garantizado.',
    horas_pedagogicas: 4,
    ejercicios_por_oa: 4,
    incluir_figuras: true,
  };

  const contenido: ContenidoRuta = {
    definiciones: {
      titulo: 'Productos notables: del área al álgebra simbólica',
      producto: 'Lámina explicativa y desafío geométrico resuelto sobre el cuadrado del binomio.',
      horas_pedagogicas: 4,
    },
    materiales: [
      'Cuaderno de matemática y papel cuadriculado.',
      'Regla graduada y lápices de dos colores.',
      'Esta guía impresa o proyectada por el docente.',
    ],
    etapa_1: {
      tiempo_minutos: 25,
      introduccion:
        'En esta etapa activarás tus conocimientos previos sobre áreas de rectángulos, igualdad en balanzas y multiplicación de expresiones algebraicas para prepararte para los productos notables.',
      actividades: [
        {
          id: '1.1',
          titulo: 'Activación con cuadrícula y balanza',
          contenido: [
            {
              tipo: 'texto',
              texto:
                'Observa la cuadrícula y la balanza en equilibrio. Antes de usar fórmulas, representa con tus palabras qué cantidad muestra cada una.',
            },
            {
              tipo: 'cuadricula',
              columnas: 6,
              filas: 4,
              celdas_sombreadas: 15,
              pie: 'Cuadrícula de 6 columnas por 4 filas con 15 casillas sombreadas.',
            },
            {
              tipo: 'balanza',
              titulo: 'Equilibrio de masas desconocidas',
              izquierda: { cajas: 2, fichas: 3 },
              derecha: { cajas: 1, fichas: 7 },
              pie: 'Cada caja tiene la misma masa positiva x y cada ficha vale 1 unidad.',
              descripcion:
                'Balanza de brazos iguales en equilibrio con 2 cajas x y 3 fichas unitarias en el platillo izquierdo, y 1 caja x con 7 fichas unitarias en el platillo derecho.',
            },
            {
              tipo: 'preguntas',
              introduccion: 'Responde brevemente en los espacios asignados.',
              items: [
                {
                  id: '1.1-p1',
                  contenido: [
                    {
                      tipo: 'texto',
                      texto:
                        '¿Qué fracción y qué porcentaje del total de casillas están sombreados en la cuadrícula?',
                    },
                  ],
                  lineas_respuesta: 2,
                },
                {
                  id: '1.1-p2',
                  contenido: [
                    {
                      tipo: 'texto',
                      texto:
                        'Explica qué operación simultánea en ambos platillos permite aislar una caja x en la balanza.',
                    },
                  ],
                  lineas_respuesta: 3,
                },
              ],
            },
          ],
        },
      ],
      cierre: [
        {
          tipo: 'texto',
          texto:
            'Muestra tus respuestas de la Actividad 1.1 a tu docente. Verifica si justificaste con claridad el valor fraccionario y el equilibrio algebraico antes de pasar a la Etapa 2.',
        },
      ],
    },
    etapa_2: {
      tiempo_minutos: 45,
      introduccion:
        'Ahora investigarás geométrica y simbólicamente cómo se transforma el cuadrado de una suma en la suma de cuatro áreas parciales, siguiendo una secuencia ordenada de trabajo.',
      actividades: [
        {
          id: '2.1',
          titulo: 'Exploración geométrica y pasos de descomposición',
          contenido: [
            {
              tipo: 'diagrama',
              titulo: 'Ruta para demostrar un producto notable',
              disposicion: 'secuencia',
              pasos: [
                'Representar el producto como un cuadrado de lado (a + b)',
                'Dividir en dos cuadrados y dos rectángulos interiores',
                'Sumar las cuatro áreas parciales y agrupar términos semejantes',
                'Verificar sustituyendo valores numéricos concretos',
              ],
              pie: 'Secuencia de trabajo desde lo pictórico hacia lo simbólico.',
              descripcion:
                'Diagrama secuencial vertical con cuatro pasos conectados por flechas que describen cómo pasar del área de un cuadrado a la expresión algebraica desarrollada.',
            },
            {
              tipo: 'figura_geometrica',
              titulo: 'Partición de un cuadrado de lado (a + b)',
              unidad: 'cm',
              puntos: [
                { id: 'A', x: 0, y: 0, etiqueta: 'A' },
                { id: 'B', x: 5, y: 0, etiqueta: 'B' },
                { id: 'C', x: 5, y: 5, etiqueta: 'C' },
                { id: 'D', x: 0, y: 5, etiqueta: 'D' },
                { id: 'E', x: 3, y: 0, etiqueta: null },
                { id: 'F', x: 3, y: 5, etiqueta: null },
                { id: 'G', x: 0, y: 3, etiqueta: null },
                { id: 'H', x: 5, y: 3, etiqueta: null },
                { id: 'I', x: 3, y: 3, etiqueta: null },
              ],
              poligonos: [
                { vertices: ['A', 'E', 'I', 'G'], relleno: 'gris' },
                { vertices: ['I', 'H', 'C', 'F'], relleno: 'blanco' },
              ],
              circulos: [],
              segmentos: [
                { inicio: 'A', fin: 'E', estilo: 'continuo', etiqueta: 'a', mostrar_longitud: true },
                { inicio: 'E', fin: 'B', estilo: 'continuo', etiqueta: 'b', mostrar_longitud: true },
                { inicio: 'E', fin: 'F', estilo: 'discontinuo', etiqueta: null, mostrar_longitud: false },
                { inicio: 'G', fin: 'H', estilo: 'discontinuo', etiqueta: null, mostrar_longitud: false },
              ],
              angulos: [
                { inicio: 'E', vertice: 'A', fin: 'G', sentido: 'antihorario', etiqueta: null, mostrar_medida: true },
              ],
              pie: 'Ejemplo concreto con a = 3 cm y b = 2 cm dividido en cuatro regiones rectangulares.',
              descripcion:
                'Cuadrado ABCD de 5 cm de lado subdividido internamente mediante líneas discontinuas a 3 cm desde A, mostrando un cuadrado gris de lado a, dos rectángulos de lados a y b, y un cuadrado blanco de lado b.',
            },
            {
              tipo: 'ecuacion',
              latex: '(a + b)^2 = a^2 + 2ab + b^2',
              explicacion:
                'Identidad del cuadrado de binomio obtenida al sumar las cuatro áreas del esquema.',
            },
            {
              tipo: 'ecuacion',
              latex: 'x = \\frac{-b + \\sqrt{b^2 - 4ac}}{2a}',
              explicacion:
                'Referencia de completación de cuadrados en expresiones cuadráticas: observa el radical y la fracción.',
            },
            {
              tipo: 'ecuacion',
              latex: '0,\\overline{3} = \\frac{1}{3}',
              explicacion:
                'Ejemplo de decimal periódico con barra superior para recordar la equivalencia exacta al trabajar con coeficientes racionales.',
            },
            {
              tipo: 'tabla',
              encabezados: ['Región', 'Base', 'Altura', 'Expresión de área'],
              filas: [
                ['Cuadrado inferior izquierdo', 'a', 'a', 'a²'],
                ['Rectángulo inferior derecho', 'b', 'a', 'ab'],
                ['Rectángulo superior izquierdo', 'a', 'b', 'ab'],
                ['Cuadrado superior derecho', 'b', 'b', 'b²'],
              ],
            },
            {
              tipo: 'grafico_cartesiano',
              titulo: 'Comparación lineal de perímetros y costos',
              eje_x: { etiqueta: 'Medida a (cm)', minimo: 0, maximo: 6, paso: 1 },
              eje_y: { etiqueta: 'Valor y', minimo: 0, maximo: 12, paso: 2 },
              rectas: [
                { id: 'L1', a: 2, b: -1, c: 0 },
                { id: 'L2', a: 1, b: -1, c: -3 },
              ],
              puntos: [
                { x: 3, y: 6, etiqueta: 'P(3, 6)', rectas: ['L1', 'L2'] },
              ],
              pie: 'Rectas L1 (y = 2x) y L2 (y = x + 3) que se intersecan en el punto P(3, 6).',
              descripcion:
                'Plano cartesiano con eje x de 0 a 6 y eje y de 0 a 12 que muestra dos rectas que se cruzan en P(3, 6).',
              mostrar_ecuaciones: true,
            },
          ],
        },
      ],
      cierre: [
        {
          tipo: 'texto',
          texto:
            'Presenta la tabla completada y la interpretación del punto P(3, 6) a tu docente. Confirma por qué (a + b)² no es igual a a² + b² antes de avanzar.',
        },
      ],
    },
    etapa_3: {
      tiempo_minutos: 65,
      introduccion:
        'Aplica los productos notables en una serie progresiva de cuatro ejercicios que van desde el desarrollo directo hasta la factorización y completación del cuadrado.',
      actividades: [
        {
          id: '3.1',
          titulo: 'Serie graduada de productos notables',
          contenido: [
            {
              tipo: 'serie_ejercicios',
              consigna:
                'Resuelve cada ejercicio mostrando los pasos intermedios. Cuando corresponda, puedes apoyarte en un bosquejo rectangular en tu cuaderno.',
              apoyo_visual: [
                {
                  tipo: 'cuadricula',
                  columnas: 5,
                  filas: 5,
                  celdas_sombreadas: 9,
                  pie: 'Referencia visual: 9 unidades sombreadas dentro de un cuadrado de lado 5.',
                },
              ],
              ejercicios: [
                {
                  id: '3.1-e1',
                  oa_principal: 'oa_1',
                  contenido: [
                    {
                      tipo: 'texto',
                      texto: 'Desarrolla la expresión algebraica (x + 4)² y reduce los términos semejantes.',
                    },
                  ],
                  lineas_respuesta: 3,
                },
                {
                  id: '3.1-e2',
                  oa_principal: 'oa_1',
                  contenido: [
                    {
                      tipo: 'texto',
                      texto:
                        'Transforma la diferencia de cuadrados en un producto de binomios conjugados:',
                    },
                    {
                      tipo: 'ecuacion',
                      latex: '9m^2 - 16',
                      explicacion: '',
                    },
                  ],
                  lineas_respuesta: 3,
                },
                {
                  id: '3.1-e3',
                  oa_principal: 'oa_1',
                  contenido: [
                    {
                      tipo: 'texto',
                      texto:
                        'Completa el cuadrado del binomio para expresar x² + 6x + 5 en la forma (x + p)² + q.',
                    },
                  ],
                  lineas_respuesta: 4,
                },
                {
                  id: '3.1-e4',
                  oa_principal: 'oa_1',
                  contenido: [
                    {
                      tipo: 'texto',
                      texto:
                        'Un patio cuadrado de lado x metros se amplía 2 metros en cada dirección. Escribe la expresión del aumento neto de superficie respecto al patio original.',
                    },
                  ],
                  lineas_respuesta: 4,
                },
              ],
            },
          ],
        },
      ],
      cierre: [
        {
          tipo: 'texto',
          texto:
            'Revisa tus cuatro desarrollos con tu docente y corrige cualquier error de signo o de doble producto antes de comenzar el producto final.',
        },
      ],
    },
    etapa_4: {
      tiempo_minutos: 45,
      introduccion:
        'En esta etapa final sintetizarás lo aprendido diseñando tu lámina explicativa y un desafío geométrico original resuelto con ambos enfoques.',
      actividades: [
        {
          id: '4.1',
          titulo: 'Elaboración de la lámina explicativa',
          contenido: [
            {
              tipo: 'texto',
              texto:
                'Construye en una hoja de cuaderno o papel cuadriculado una lámina que explique el cuadrado del binomio a otro estudiante de 8° básico. Debe incluir: un diagrama de áreas con dimensiones elegidas por ti, el desarrollo simbólico paso a paso, un error frecuente y cómo evitarlo, y un problema breve con su verificación numérica.',
            },
            {
              tipo: 'preguntas',
              introduccion: 'Antes de entregar, responde esta breve autoevaluación:',
              items: [
                {
                  id: '4.1-p1',
                  contenido: [
                    {
                      tipo: 'texto',
                      texto:
                        '¿Qué parte de tu explicación visual ayuda más a evitar olvidar el término 2ab?',
                    },
                  ],
                  lineas_respuesta: 3,
                },
              ],
            },
          ],
        },
      ],
      cierre: [
        {
          tipo: 'texto',
          texto:
            'Acuerda con tu docente la revisión final de la lámina aplicando la rúbrica del producto y define qué ajuste mejora aún más la claridad de tu presentación.',
        },
      ],
    },
    rubrica: [
      {
        criterio: 'Representación pictórica y geométrica',
        por_lograr: 'No incluye esquema geométrico o las dimensiones no coinciden con la expresión.',
        inicial: 'Dibuja un cuadrado dividido, pero omite etiquetas o confunde el área de los rectángulos.',
        logrado: 'Representa con precisión las cuatro regiones del cuadrado de lado (a + b) con etiquetas correctas.',
        excelencia: 'Presenta una representación proporcional, clara y conectada explícitamente con cada término algebraico.',
      },
      {
        criterio: 'Desarrollo simbólico y transformación',
        por_lograr: 'Omite el término central 2ab o comete múltiples errores de signos y exponentes.',
        inicial: 'Aplica parcialmente la identidad con apoyo, presentando errores aislados en la reducción.',
        logrado: 'Transforma correctamente entre producto y suma verificando todos los términos y signos.',
        excelencia: 'Ejecuta desarrollos y factorizaciones con fluidez e incluye verificación numérica independiente.',
      },
      {
        criterio: 'Aplicación y comunicación matemática',
        por_lograr: 'No explica el procedimiento ni identifica errores frecuentes.',
        inicial: 'Describe pasos de forma incompleta o poco clara para un lector externo.',
        logrado: 'Explica el proceso en secuencia comprensible e incluye un error frecuente corregido.',
        excelencia: 'Comunica con rigor y lenguaje accesible, anticipando dudas y justificando cada transición.',
      },
    ],
    anexos: [
      {
        titulo: 'Anexo 1 · Ficha de consulta rápida',
        contenido: [
          {
            tipo: 'tabla',
            encabezados: ['Producto notable', 'Forma factorizada', 'Forma desarrollada'],
            filas: [
              ['Cuadrado de suma', '(a + b)²', 'a² + 2ab + b²'],
              ['Cuadrado de resta', '(a − b)²', 'a² − 2ab + b²'],
              ['Suma por diferencia', '(a + b)(a − b)', 'a² − b²'],
            ],
          },
        ],
      },
    ],
    revision_docente: {
      alertas: [
        'Ruta de demostración técnica v1.7.0 creada para probar el renderizado web, las 5 figuras vectoriales/PNG y la exportación Word con ecuaciones nativas OMML.',
      ],
      cobertura_oa: [
        {
          oa_id: 'oa_1',
          componente_oa: 'Productos notables de manera concreta, pictórica y simbólica, completando el cuadrado y aplicando a contextos.',
          actividades: ['1.1', '2.1', '3.1', '4.1'],
          evidencia:
            'Esquema de áreas en Actividad 2.1, cuatro ejercicios graduados en Actividad 3.1 y lámina explicativa con problema contextualizado en Actividad 4.1.',
        },
      ],
      solucionario: [
        {
          actividad_id: '1.1',
          item_id: '1.1-p1',
          orientacion: 'Fracción y porcentaje a partir de 15 de 24 casillas.',
          desarrollo: [
            {
              tipo: 'ecuacion',
              latex: '\\frac{15}{24} = \\frac{5}{8} = 0,625 = 62,5\\%',
              explicacion: 'Se simplifica por 3 y luego se expresa como decimal y porcentaje.',
            },
          ],
        },
        {
          actividad_id: '1.1',
          item_id: '1.1-p2',
          orientacion: 'Quitar una caja x y tres fichas de ambos platillos mantiene el equilibrio.',
          desarrollo: [
            {
              tipo: 'texto',
              texto: '2x + 3 = x + 7 → restando x y 3 en ambos lados se obtiene x = 4.',
            },
          ],
        },
        {
          actividad_id: '2.1',
          item_id: null,
          orientacion: 'Orientación para la exploración guiada y el gráfico cartesiano.',
          desarrollo: [
            {
              tipo: 'texto',
              texto:
                'Enfatizar que las cuatro áreas suman a² + ab + ab + b² = a² + 2ab + b². En el gráfico cartesiano, P(3, 6) satisface simultáneamente 2(3) − 6 = 0 y 3 − 6 = −3.',
            },
          ],
        },
        {
          actividad_id: '3.1',
          item_id: '3.1-e1',
          orientacion: 'Desarrollo del cuadrado de binomio (x + 4)².',
          desarrollo: [
            {
              tipo: 'ecuacion',
              latex: '(x + 4)^2 = x^2 + 8x + 16',
              explicacion: 'Incluye el doble producto 2 · x · 4 = 8x.',
            },
          ],
        },
        {
          actividad_id: '3.1',
          item_id: '3.1-e2',
          orientacion: 'Factorización por suma por su diferencia.',
          desarrollo: [
            {
              tipo: 'ecuacion',
              latex: '9m^2 - 16 = (3m + 4)(3m - 4)',
              explicacion: 'Se reconocen las raíces exactas 3m y 4.',
            },
          ],
        },
        {
          actividad_id: '3.1',
          item_id: '3.1-e3',
          orientacion: 'Completación del cuadrado del binomio.',
          desarrollo: [
            {
              tipo: 'ecuacion',
              latex: 'x^2 + 6x + 5 = (x + 3)^2 - 9 + 5 = (x + 3)^2 - 4',
              explicacion: 'Se suma y resta (6/2)² = 9 para completar (x + 3)².',
            },
          ],
        },
        {
          actividad_id: '3.1',
          item_id: '3.1-e4',
          orientacion: 'Cálculo de diferencia de áreas en ampliación del patio.',
          desarrollo: [
            {
              tipo: 'ecuacion',
              latex: '(x + 2)^2 - x^2 = (x^2 + 4x + 4) - x^2 = 4x + 4',
              explicacion: 'El aumento neto corresponde a 4x + 4 metros cuadrados.',
            },
          ],
        },
        {
          actividad_id: '4.1',
          item_id: '4.1-p1',
          orientacion: 'Respuesta abierta reflexiva ligada al producto final.',
          desarrollo: [
            {
              tipo: 'texto',
              texto:
                'Valorar que el estudiante mencione explícitamente los dos rectángulos de lados a y b (área total 2ab) como evidencia visual contra el error (a + b)² = a² + b².',
            },
          ],
        },
      ],
    },
  };

  return {
    version: '1.7.0',
    entrada,
    objetivos_aprendizaje: [{ id: 'oa_1', codigo: 'MA1M OA 03', texto: OA_03_TEXTO }],
    origen_definiciones: {
      titulo: 'propuesto_por_modelo',
      producto: 'aportado',
      horas_pedagogicas: 'aportado',
    },
    generacion: {
      fecha: new Date().toISOString(),
      modelo: 'sin_api',
      modo: 'demostracion',
      fuentes_curriculares: [],
      response_id: null,
      minutos_totales: 180,
      incluir_revision_docente: true,
      incluir_figuras: true,
    },
    contenido,
  };
}
