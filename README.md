# PlanOA · Rutas de Aprendizaje (v1.7.0)

Aplicación web construida en **Next.js 16 (App Router) + TypeScript + Supabase + Vercel** que implementa la funcionalidad completa del motor de generación de Rutas de Aprendizaje (`rutas-de-aprendizaje` v1.7.0):

- **Autenticación por usuario y RLS:** cuentas con correo y contraseña mediante Supabase Auth (`@supabase/ssr` y `proxy.ts` de Next.js 16). Cada docente accede únicamente a sus propias rutas y lotes.
- **Currículo MINEDUC en Supabase:** `13` documentos oficiales (Bases Curriculares y Programas de Estudio), `12` cursos (`7° básico` a `2° medio` en Matemática, Lengua y Literatura e Historia, Geografía y Ciencias Sociales), `257` Objetivos de Aprendizaje y `4.228` páginas PDF indexadas con trazabilidad SHA-256.
- **Modos de operación:**
  - **Validar sin API:** verifica tabla/formulario, OA oficiales, fuentes curriculares y límites de contexto.
  - **Preparar y guardar solicitud:** compila el JSON Schema Draft 2020-12 estricto (`x-prompt`) y guarda la solicitud lista para descargar o generar.
  - **Generar con IA (OpenAI Responses API):** transmisión SSE en tiempo real con selección de modelo en la interfaz y validación estructural post-generación.
  - **Carga masiva CSV / XLSX:** lectura con detección de delimitador (`,`, `;`, `\t`), rechazo de fórmulas en Excel, vista previa y ejecución por lote con opción `--continuar`.
  - **Ruta Demo (v1.7.0):** ruta completa (`MA1M OA 03`, 4 horas pedagógicas = 180 min) que ejercita los 5 tipos de bloques visuales, ecuaciones LaTeX, rúbrica, anexos y revisión docente.
  - **Importar JSON → Word:** permite cargar un `ruta_generada.json` existente para visualizarlo y exportarlo a `.docx` sin consumir la API.
- **Exportación nativa Word (`.docx`):** documentos del **Estudiante** y **Docente** con ecuaciones matemáticas nativas **OMML** (`m:oMathPara`, fracciones, raíces, barras superiores y exponentes) e imágenes **PNG** rasterizadas desde SVG en el servidor con `@resvg/resvg-js`.

## Variables de entorno

Copia `.env.example` a `.env.local` y configura:

```dotenv
NEXT_SUPABASE_URL=https://sqnliwpmtbggufllxcua.supabase.co
NEXT_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
OPENAI_API_KEY=
OPENAI_MODEL=gpt-5.4
```

> **Nota:** La app gestiona la autenticación desde el servidor (`/api/auth/login` y `/api/auth/signup`), por lo que acepta tanto `NEXT_SUPABASE_URL` / `NEXT_SUPABASE_PUBLISHABLE_KEY` (variables solo de servidor o *Sensitive*) como `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.

> **Importante:** `OPENAI_API_KEY` es solo del servidor y nunca se expone al navegador. En Vercel, configúrala en **Project Settings → Environment Variables**.

## Base de datos y carga curricular (Supabase)

1. Aplica la migración [20261225000001_init_planoa.sql](supabase/migrations/20261225000001_init_planoa.sql) en tu proyecto Supabase.
2. El script `scripts/seed-curriculum.mjs` carga los 13 documentos, 12 cursos, 257 OA y 4.228 páginas curriculares en Supabase usando `SUPABASE_PLANOA_TOKEN`.

## Comandos principales

```bash
npm install
npm test        # Pruebas unitarias e integración (Vitest)
npm run lint    # Verificación estricta de TypeScript (tsc --noEmit)
npm run build   # Compilación de producción (Next.js 16)
npm run dev     # Servidor de desarrollo local
```

## Estructura principal

- `src/lib/engine/` — Motor PlanOA v1.7.0 en TypeScript (`opciones`, `objetivos`, `entrada`, `curriculo`, `prompts`, `validacion`, `demo`, `figures/`, `word/`).
- `src/app/api/` — Route Handlers de Next.js con verificación de sesión y **Vercel Custom Metrics** (`@vercel/functions`).
- `src/components/` — Interfaz editorial académica en Vanilla CSS con KaTeX y renderizado SVG en línea.
- `data/` — Prompts, JSON Schemas, configuración v1.7.0, índice curricular, plantillas CSV/XLSX y fuentes DejaVu para rasterización PNG.
- `supabase/migrations/` — Esquema PostgreSQL con índices y políticas RLS.