'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Download,
  FileSpreadsheet,
  FileText,
  Loader2,
  Play,
  ShieldCheck,
  Sparkles,
  Upload,
} from 'lucide-react';
import type { AIProviderId, AIProviderInfo } from '@/lib/ai/catalog';
import type { UserAISettingsSummary } from '@/lib/ai/settings';
import type {
  CursoCatalogo,
  ObjetivoCatalogo,
} from '@/lib/engine/types';

interface NewRouteStudioProps {
  courses: CursoCatalogo[];
  initialCourseId: string;
  initialObjectives: ObjetivoCatalogo[];
  aiSettings: UserAISettingsSummary;
  providersCatalog: AIProviderInfo[];
}

interface StreamProgress {
  phase: 'iniciando' | 'generando' | 'validando' | 'completado' | 'error';
  chars: number;
  estimatedTokens: number;
  elapsedMs: number;
  message?: string;
  routeId?: string;
}

interface ValidationFeedback {
  ok: boolean;
  mode: string;
  savedId: string | null;
  campos_por_proponer: string[];
  fuentes_curriculares: Array<{ id: string; titulo: string; paginas: number[] }>;
  caracteres_contexto: number;
}

interface BatchPreviewRow {
  id_ruta: string;
  asignatura: string;
  curso: string;
  objetivos: Array<{ id: string; codigo: string | null }>;
  incluir_figuras: boolean;
  horas_pedagogicas: number | null;
  ejercicios_por_oa: number | null;
  fuentes: string[];
  caracteres_contexto: number;
  entrada: Record<string, unknown>;
}

interface BatchRowStatus {
  id_ruta: string;
  routeId?: string;
  estado: 'pendiente' | 'generando' | 'completado' | 'error' | 'detenido';
  error?: string;
  titulo?: string;
}

const TIPO_LABEL: Record<string, string> = {
  conocimiento: 'Conocimiento',
  habilidad: 'Habilidad',
  actitud: 'Actitud',
};

function readSseStream(
  response: Response,
  onEvent: (event: string, data: Record<string, unknown>) => void
): Promise<void> {
  if (!response.body) {
    return Promise.reject(new Error('El servidor no devolvió un flujo SSE.'));
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  const pump = (): Promise<void> =>
    reader.read().then(({ done, value }) => {
      if (done) return;
      buffer += decoder.decode(value, { stream: true });
      const blocks = buffer.split('\n\n');
      buffer = blocks.pop() ?? '';
      for (const block of blocks) {
        let eventName = 'message';
        let dataStr = '';
        for (const line of block.split('\n')) {
          if (line.startsWith('event:')) eventName = line.slice(6).trim();
          else if (line.startsWith('data:')) dataStr += line.slice(5).trim();
        }
        if (dataStr) {
          try {
            onEvent(eventName, JSON.parse(dataStr) as Record<string, unknown>);
          } catch {
            // Ignore malformed keep-alive fragments
          }
        }
      }
      return pump();
    });

  return pump();
}

function StudioInner({
  courses,
  initialCourseId,
  initialObjectives,
  aiSettings,
  providersCatalog,
}: NewRouteStudioProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const preOaCode = searchParams.get('oa');

  const initialCourse = useMemo(
    () => courses.find((c) => c.id === initialCourseId) ?? courses[0],
    [courses, initialCourseId]
  );

  const initialProviderInfo = useMemo(
    () =>
      providersCatalog.find((p) => p.id === aiSettings.defaultProvider) ?? providersCatalog[0],
    [providersCatalog, aiSettings.defaultProvider]
  );
  const initialIsCatalogModel = initialProviderInfo.models.some(
    (m) => m.id === aiSettings.defaultModel
  );

  const [tab, setTab] = useState<'individual' | 'lote'>('individual');
  const [ciclo, setCiclo] = useState<'Básica' | 'Media'>(initialCourse?.ciclo ?? 'Media');
  const [curso, setCurso] = useState(initialCourse?.curso ?? '1° Medio');
  const [selectedCourseId, setSelectedCourseId] = useState(initialCourse?.id ?? '');
  const [tipoFiltro, setTipoFiltro] = useState('');

  const [courseObjectives, setCourseObjectives] = useState<ObjetivoCatalogo[]>(initialObjectives);
  const [loadingObjectives, setLoadingObjectives] = useState(false);
  const [loadedCourseId, setLoadedCourseId] = useState(initialCourseId);
  const [expandedInd, setExpandedInd] = useState<Record<string, boolean>>({});

  const [selectedOaCodes, setSelectedOaCodes] = useState<string[]>(() => {
    if (preOaCode) return [preOaCode];
    return initialCourse?.id === 'matematica_1-medio' ? ['MA1M OA 03'] : [];
  });

  const [idRuta, setIdRuta] = useState('RUTA-001');
  const [producto, setProducto] = useState('');
  const [horasPedagogicas, setHorasPedagogicas] = useState('');
  const [ejerciciosPorOa, setEjerciciosPorOa] = useState('');
  const [contexto, setContexto] = useState('');
  const [recursos, setRecursos] = useState(
    'Cuaderno, papel cuadriculado, regla y lápices. Acceso a internet no garantizado.'
  );
  const [incluirFiguras, setIncluirFiguras] = useState(true);
  const [incluirRevision, setIncluirRevision] = useState(true);
  const [selectedProvider, setSelectedProvider] = useState<AIProviderId>(
    aiSettings.defaultProvider
  );
  const [selectedModel, setSelectedModel] = useState<string>(
    initialIsCatalogModel ? aiSettings.defaultModel : initialProviderInfo.defaultModel
  );
  const [customModel, setCustomModel] = useState<string>(
    initialIsCatalogModel ? '' : aiSettings.defaultModel
  );

  const [busyMode, setBusyMode] = useState<'validar' | 'preparar' | 'generar' | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [validationRes, setValidationRes] = useState<ValidationFeedback | null>(null);
  const [progress, setProgress] = useState<StreamProgress | null>(null);

  // Batch tab state
  const [batchFile, setBatchFile] = useState<File | null>(null);
  const [batchSheet, setBatchSheet] = useState('Rutas');
  const [batchName, setBatchName] = useState('');
  const [batchContinuar, setBatchContinuar] = useState(true);
  const [batchLoading, setBatchLoading] = useState(false);
  const [batchError, setBatchError] = useState<string | null>(null);
  const [batchPreview, setBatchPreview] = useState<BatchPreviewRow[]>([]);
  const [batchId, setBatchId] = useState<string | null>(null);
  const [batchStatuses, setBatchStatuses] = useState<BatchRowStatus[]>([]);
  const [batchRunning, setBatchRunning] = useState(false);

  const cursosEnCiclo = useMemo(() => {
    const seen = new Map<string, number>();
    for (const c of courses) {
      if (c.ciclo === ciclo && !seen.has(c.curso)) {
        seen.set(c.curso, c.curso_orden);
      }
    }
    return Array.from(seen.entries())
      .sort((a, b) => a[1] - b[1])
      .map(([name]) => name);
  }, [courses, ciclo]);

  const asignaturasEnCurso = useMemo(() => {
    return courses
      .filter((c) => c.ciclo === ciclo && c.curso === curso)
      .sort((a, b) => a.asignatura.localeCompare(b.asignatura, 'es'));
  }, [courses, ciclo, curso]);

  const activeCourse = useMemo(
    () => courses.find((c) => c.id === selectedCourseId) ?? null,
    [courses, selectedCourseId]
  );

  // Keep curso & selectedCourseId aligned when ciclo changes
  useEffect(() => {
    if (!cursosEnCiclo.includes(curso) && cursosEnCiclo[0]) {
      setCurso(cursosEnCiclo[0]);
    }
  }, [cursosEnCiclo, curso]);

  useEffect(() => {
    if (
      asignaturasEnCurso.length > 0 &&
      !asignaturasEnCurso.some((c) => c.id === selectedCourseId)
    ) {
      setSelectedCourseId(asignaturasEnCurso[0].id);
      setSelectedOaCodes([]);
      setTipoFiltro('');
    }
  }, [asignaturasEnCurso, selectedCourseId]);

  // Dynamically load objectives + indicators whenever selectedCourseId changes
  useEffect(() => {
    if (!selectedCourseId || selectedCourseId === loadedCourseId) return;
    let active = true;
    setLoadingObjectives(true);
    fetch(
      `/api/curriculum?course_id=${encodeURIComponent(selectedCourseId)}&include_indicators=true`
    )
      .then((res) => res.json())
      .then((data) => {
        if (active && Array.isArray(data.objectives)) {
          setCourseObjectives(data.objectives as ObjetivoCatalogo[]);
          setLoadedCourseId(selectedCourseId);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingObjectives(false);
      });
    return () => {
      active = false;
    };
  }, [selectedCourseId, loadedCourseId]);

  const visibleObjectives = useMemo(() => {
    if (!tipoFiltro) return courseObjectives;
    return courseObjectives.filter((o) => o.tipo_objetivo === tipoFiltro);
  }, [courseObjectives, tipoFiltro]);

  const activeProviderInfo = useMemo(
    () => providersCatalog.find((p) => p.id === selectedProvider) ?? providersCatalog[0],
    [providersCatalog, selectedProvider]
  );
  const selectedProviderStatus = aiSettings.providers[selectedProvider];
  const effectiveModel = customModel.trim() || selectedModel;

  function handleProviderChange(nextProvider: AIProviderId) {
    setSelectedProvider(nextProvider);
    const info = providersCatalog.find((p) => p.id === nextProvider);
    if (info) {
      if (aiSettings.defaultProvider === nextProvider) {
        const isCat = info.models.some((m) => m.id === aiSettings.defaultModel);
        setSelectedModel(isCat ? aiSettings.defaultModel : info.defaultModel);
        setCustomModel(isCat ? '' : aiSettings.defaultModel);
      } else {
        setSelectedModel(info.defaultModel);
        setCustomModel('');
      }
    }
  }

  function toggleOa(code: string) {
    setSelectedOaCodes((prev) =>
      prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]
    );
  }

  function buildEntradaPayload(): Record<string, unknown> {
    if (!activeCourse) {
      throw new Error('Selecciona un curso válido.');
    }
    const payload: Record<string, unknown> = {
      id_ruta: idRuta.trim(),
      asignatura: activeCourse.asignatura,
      curso: activeCourse.curso,
      producto: producto.trim() || null,
      contexto: contexto.trim() || null,
      recursos_disponibles: recursos.trim() || null,
      horas_pedagogicas: horasPedagogicas.trim() ? Number.parseInt(horasPedagogicas, 10) : null,
      ejercicios_por_oa: ejerciciosPorOa.trim() ? Number.parseInt(ejerciciosPorOa, 10) : null,
      incluir_figuras: incluirFiguras,
    };
    selectedOaCodes.forEach((code, idx) => {
      if (idx === 0) {
        payload.oa_codigo = code;
        payload.oa_texto = null;
      } else {
        payload[`oa_codigo_${idx + 1}`] = code;
        payload[`oa_texto_${idx + 1}`] = null;
      }
    });
    return payload;
  }

  async function handleValidate(mode: 'validar' | 'preparar', guardar: boolean) {
    if (selectedOaCodes.length === 0) {
      setErrorMsg('Selecciona al menos un Objetivo de Aprendizaje (OA).');
      return;
    }
    setBusyMode(mode);
    setErrorMsg(null);
    setValidationRes(null);
    setProgress(null);
    try {
      const res = await fetch('/api/routes/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          entrada: buildEntradaPayload(),
          incluir_revision_docente: incluirRevision,
          proveedor: selectedProvider,
          modelo: effectiveModel,
          mode,
          guardar,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error de validación.');
      setValidationRes(data as ValidationFeedback);
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setBusyMode(null);
    }
  }

  async function handleGenerate() {
    if (selectedOaCodes.length === 0) {
      setErrorMsg('Selecciona al menos un Objetivo de Aprendizaje (OA).');
      return;
    }
    setBusyMode('generar');
    setErrorMsg(null);
    setValidationRes(null);
    setProgress({ phase: 'iniciando', chars: 0, estimatedTokens: 0, elapsedMs: 0 });
    try {
      const res = await fetch('/api/routes/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          entrada: buildEntradaPayload(),
          incluir_revision_docente: incluirRevision,
          proveedor: selectedProvider,
          modelo: effectiveModel,
        }),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error((data as { error?: string }).error || `Error HTTP ${res.status}`);
      }

      await readSseStream(res, (event, data) => {
        if (event === 'started') {
          setProgress({
            phase: 'generando',
            chars: 0,
            estimatedTokens: 0,
            elapsedMs: 0,
            routeId: data.routeId as string | undefined,
          });
        } else if (event === 'progress') {
          setProgress((prev) => ({
            ...prev,
            phase: 'generando',
            chars: Number(data.chars ?? 0),
            estimatedTokens: Number(data.estimatedTokens ?? 0),
            elapsedMs: Number(data.elapsedMs ?? 0),
          }));
        } else if (event === 'validating') {
          setProgress((prev) => ({
            ...prev,
            phase: 'validando',
            chars: Number(data.chars ?? prev?.chars ?? 0),
            estimatedTokens: Math.ceil(Number(data.chars ?? prev?.chars ?? 0) / 4),
            elapsedMs: Number(data.elapsedMs ?? prev?.elapsedMs ?? 0),
          }));
        } else if (event === 'completed') {
          const rid = data.routeId as string;
          setProgress((prev) => ({
            phase: 'completado',
            chars: prev?.chars ?? 0,
            estimatedTokens: prev?.estimatedTokens ?? 0,
            elapsedMs: prev?.elapsedMs ?? 0,
            routeId: rid,
            message: `Ruta generada y validada (${data.minutosTotales} min).`,
          }));
          router.push(`/rutas/${rid}`);
          router.refresh();
        } else if (event === 'error') {
          setErrorMsg(String(data.error ?? 'Error al generar la ruta.'));
          setProgress((prev) => ({
            phase: 'error',
            chars: prev?.chars ?? 0,
            estimatedTokens: prev?.estimatedTokens ?? 0,
            elapsedMs: prev?.elapsedMs ?? 0,
            routeId: data.routeId as string | undefined,
          }));
        }
      });
    } catch (err) {
      setErrorMsg((err as Error).message);
      setProgress(null);
    } finally {
      setBusyMode(null);
    }
  }

  async function handleBatchUpload(guardar: boolean) {
    if (!batchFile) {
      setBatchError('Selecciona un archivo .csv o .xlsx primero.');
      return;
    }
    setBatchLoading(true);
    setBatchError(null);
    try {
      const fd = new FormData();
      fd.append('file', batchFile);
      fd.append('hoja', batchSheet);
      fd.append('nombre', batchName.trim() || batchFile.name);
      fd.append('guardar', String(guardar));
      fd.append('incluir_revision_docente', String(incluirRevision));
      fd.append('proveedor', selectedProvider);
      fd.append('modelo', effectiveModel);

      const res = await fetch('/api/routes/import-batch', { method: 'POST', body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error al procesar el archivo.');

      const rows = (data.rows ?? []) as BatchPreviewRow[];
      setBatchPreview(rows);
      if (guardar && data.batch) {
        setBatchId(data.batch.id as string);
        const savedRoutes = (data.routes ?? []) as Array<{ id: string; id_ruta: string }>;
        const idMap = new Map(savedRoutes.map((s) => [s.id_ruta, s.id]));
        setBatchStatuses(
          rows.map((r) => ({
            id_ruta: r.id_ruta,
            routeId: idMap.get(r.id_ruta),
            estado: 'pendiente',
          }))
        );
      } else {
        setBatchId(null);
        setBatchStatuses([]);
      }
    } catch (err) {
      setBatchError((err as Error).message);
    } finally {
      setBatchLoading(false);
    }
  }

  async function handleRunBatch() {
    if (!batchId || batchPreview.length === 0) return;
    setBatchRunning(true);
    setBatchError(null);
    const idMap = new Map(batchStatuses.map((s) => [s.id_ruta, s.routeId]));

    for (let i = 0; i < batchPreview.length; i++) {
      const row = batchPreview[i];
      const existingRouteId = idMap.get(row.id_ruta);
      setBatchStatuses((prev) =>
        prev.map((s) => (s.id_ruta === row.id_ruta ? { ...s, estado: 'generando', error: undefined } : s))
      );

      let rowFailed = false;
      try {
        const res = await fetch('/api/routes/generate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            entrada: row.entrada,
            incluir_revision_docente: incluirRevision,
            proveedor: selectedProvider,
            modelo: effectiveModel,
            batch_id: batchId,
            route_id: existingRouteId ?? null,
          }),
        });
        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          throw new Error((data as { error?: string }).error || `Error HTTP ${res.status}`);
        }
        await readSseStream(res, (event, data) => {
          if (event === 'completed') {
            setBatchStatuses((prev) =>
              prev.map((s) =>
                s.id_ruta === row.id_ruta
                  ? {
                      ...s,
                      estado: 'completado',
                      routeId: String(data.routeId ?? existingRouteId ?? ''),
                      titulo: String(data.titulo ?? ''),
                    }
                  : s
              )
            );
          } else if (event === 'error') {
            rowFailed = true;
            setBatchStatuses((prev) =>
              prev.map((s) =>
                s.id_ruta === row.id_ruta
                  ? { ...s, estado: 'error', error: String(data.error ?? 'Error en generación') }
                  : s
              )
            );
          }
        });
      } catch (err) {
        rowFailed = true;
        setBatchStatuses((prev) =>
          prev.map((s) =>
            s.id_ruta === row.id_ruta
              ? { ...s, estado: 'error', error: (err as Error).message }
              : s
          )
        );
      }

      if (rowFailed && !batchContinuar) {
        setBatchStatuses((prev) =>
          prev.map((s, idx) => (idx > i && s.estado === 'pendiente' ? { ...s, estado: 'detenido' } : s))
        );
        break;
      }
    }

    setBatchRunning(false);
    router.refresh();
  }

  const providerSelectorBar = (
    <div className="form-grid-3" style={{ padding: 14, borderRadius: 'var(--radius-md)', background: 'var(--bg-paper)', border: '1px solid var(--border)' }}>
      <div>
        <label className="field-label" htmlFor="sel-provider">
          Proveedor de IA
        </label>
        <select
          id="sel-provider"
          className="select"
          value={selectedProvider}
          onChange={(e) => handleProviderChange(e.target.value as AIProviderId)}
        >
          {providersCatalog.map((p) => {
            const st = aiSettings.providers[p.id];
            const suffix = st.source === 'user' ? ' · Clave personal' : st.source === 'server' ? ' · Servidor' : ' · Sin clave';
            return (
              <option key={p.id} value={p.id}>
                {p.name}
                {suffix}
              </option>
            );
          })}
        </select>
      </div>
      <div>
        <label className="field-label" htmlFor="sel-model">
          Modelo ({activeProviderInfo.apiLabel})
        </label>
        <select
          id="sel-model"
          className="select"
          value={selectedModel}
          onChange={(e) => {
            setSelectedModel(e.target.value);
            setCustomModel('');
          }}
        >
          {activeProviderInfo.models.map((m) => (
            <option key={m.id} value={m.id}>
              {m.label} — {m.tier}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label className="field-label" htmlFor="inp-custom-model">
          Modelo personalizado (opcional)
        </label>
        <input
          id="inp-custom-model"
          type="text"
          className="input mono"
          placeholder={`Por defecto: ${selectedModel}`}
          value={customModel}
          onChange={(e) => setCustomModel(e.target.value)}
        />
      </div>
    </div>
  );

  return (
    <div className="stack-lg">
      <div className="page-header">
        <div>
          <h1 className="page-title">Nueva Ruta de Aprendizaje</h1>
          <p className="page-subtitle">
            Crea una ruta para cualquier curso de 1° Básico a 4° Medio con OA oficiales e Indicadores de Evaluación MINEDUC, o importa una planilla CSV/XLSX.
          </p>
        </div>
      </div>

      {!selectedProviderStatus?.configured && (
        <div className="notice notice-warn">
          <AlertCircle size={17} style={{ flexShrink: 0, marginTop: 2 }} />
          <div>
            <strong>Sin clave API configurada para {activeProviderInfo.name}.</strong> Puedes usar{' '}
            <strong>Validar sin API</strong>, <strong>Preparar solicitud</strong>, importar lotes CSV/XLSX y probar la{' '}
            <strong>Ruta Demo (v1.7.0)</strong>. Para generar con IA, ingresa tu clave secreta en{' '}
            <Link href="/configuracion" style={{ color: 'var(--teal)', fontWeight: 700, textDecoration: 'underline' }}>
              Configuración → Claves API
            </Link>{' '}
            o cambia de proveedor.
          </div>
        </div>
      )}

      <div className="tabs">
        <button
          type="button"
          className={`tab-btn${tab === 'individual' ? ' active' : ''}`}
          onClick={() => setTab('individual')}
        >
          <FileText size={16} />
          <span>Ruta individual</span>
        </button>
        <button
          type="button"
          className={`tab-btn${tab === 'lote' ? ' active' : ''}`}
          onClick={() => setTab('lote')}
        >
          <FileSpreadsheet size={16} />
          <span>Carga masiva (CSV / XLSX)</span>
        </button>
      </div>

      {tab === 'individual' ? (
        <div className="surface surface-pad stack-lg">
          <div className="form-grid-4">
            <div>
              <label className="field-label" htmlFor="sel-ciclo">
                Ciclo
              </label>
              <select
                id="sel-ciclo"
                className="select"
                value={ciclo}
                onChange={(e) => setCiclo(e.target.value as 'Básica' | 'Media')}
              >
                <option value="Básica">Básica (1° – 8°)</option>
                <option value="Media">Media (1° – 4°)</option>
              </select>
            </div>
            <div>
              <label className="field-label" htmlFor="sel-curso">
                Curso
              </label>
              <select
                id="sel-curso"
                className="select"
                value={curso}
                onChange={(e) => setCurso(e.target.value)}
              >
                {cursosEnCiclo.map((cName) => (
                  <option key={cName} value={cName}>
                    {cName}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="field-label" htmlFor="sel-asignatura">
                Asignatura
              </label>
              <select
                id="sel-asignatura"
                className="select"
                value={selectedCourseId}
                onChange={(e) => {
                  setSelectedCourseId(e.target.value);
                  setSelectedOaCodes([]);
                  setTipoFiltro('');
                }}
              >
                {asignaturasEnCurso.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.asignatura}
                    {c.plan === 'plan_diferenciado_hc' ? ' (Plan Diferenciado)' : ''}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="field-label" htmlFor="inp-id-ruta">
                Código (id_ruta)
              </label>
              <input
                id="inp-id-ruta"
                type="text"
                className="input mono"
                required
                placeholder="001"
                value={idRuta}
                onChange={(e) => setIdRuta(e.target.value)}
              />
            </div>
          </div>

          {activeCourse && (
            <div className="notice notice-info" style={{ padding: '9px 13px', fontSize: 13 }}>
              <BookOpen size={15} style={{ flexShrink: 0, marginTop: 1 }} />
              <span>
                Fuente curricular activa:{' '}
                <strong>
                  {activeCourse.tiene_programa_pdf
                    ? 'Programa PDF completo + Bases Curriculares + Indicadores de Evaluación MINEDUC'
                    : 'Objetivos oficiales + Indicadores de Evaluación MINEDUC'}
                </strong>
                {activeCourse.plan === 'plan_diferenciado_hc' && ' · Plan Diferenciado HC'}
              </span>
            </div>
          )}

          <div>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: 8,
                marginBottom: 10,
              }}
            >
              <label className="field-label" style={{ marginBottom: 0 }}>
                Objetivos de Aprendizaje oficiales ({selectedOaCodes.length} seleccionado
                {selectedOaCodes.length === 1 ? '' : 's'})
              </label>
              <div className="row-wrap">
                {(['', 'conocimiento', 'habilidad', 'actitud'] as const).map((t) => (
                  <button
                    key={t || 'all'}
                    type="button"
                    className={`btn btn-sm ${tipoFiltro === t ? 'btn-primary' : 'btn-secondary'}`}
                    onClick={() => setTipoFiltro(t)}
                  >
                    {t === '' ? 'Todos' : TIPO_LABEL[t]}
                  </button>
                ))}
              </div>
            </div>

            {loadingObjectives ? (
              <div className="empty-state" style={{ padding: 28 }}>
                <Loader2 size={20} className="spin" />
                <p style={{ marginTop: 8 }}>Cargando OA e indicadores…</p>
              </div>
            ) : (
              <div className="oa-list">
                {visibleObjectives.map((oa) => {
                  const selected = selectedOaCodes.includes(oa.oa_code);
                  const inds = oa.indicadores ?? [];
                  const showInds = Boolean(expandedInd[oa.oa_code]);
                  const unitsInfo = (oa.unidades ?? [])
                    .map((uNum) => {
                      const u = activeCourse?.unidades?.find((x) => x.numero === uNum);
                      return u ? `U${uNum} (${u.horas_pedagogicas_unidad} h ref.)` : `U${uNum}`;
                    })
                    .join(', ');
                  return (
                    <div key={oa.oa_code} className={`oa-item${selected ? ' selected' : ''}`} style={{ flexDirection: 'column', gap: 6 }}>
                      <label style={{ display: 'flex', gap: 11, cursor: 'pointer', width: '100%' }}>
                        <input
                          type="checkbox"
                          checked={selected}
                          onChange={() => toggleOa(oa.oa_code)}
                        />
                        <div style={{ flex: 1 }}>
                          <div className="row-wrap" style={{ marginBottom: 4 }}>
                            <span className="mono" style={{ fontWeight: 700, color: 'var(--teal)' }}>
                              {oa.oa_code}
                            </span>
                            <span
                              className={`badge ${
                                oa.tipo_objetivo === 'conocimiento'
                                  ? 'badge-preparado'
                                  : oa.tipo_objetivo === 'habilidad'
                                    ? 'badge-completado'
                                    : 'badge-demo'
                              }`}
                            >
                              {TIPO_LABEL[oa.tipo_objetivo] ?? oa.tipo_objetivo}
                            </span>
                            {oa.eje_nucleo && (
                              <span style={{ fontSize: 12, color: 'var(--ink-secondary)' }}>
                                {oa.eje_nucleo}
                              </span>
                            )}
                            {unitsInfo && (
                              <span style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>
                                · {unitsInfo}
                              </span>
                            )}
                          </div>
                          <p style={{ fontSize: 13.5, color: 'var(--ink)', whiteSpace: 'pre-line' }}>
                            {oa.texto}
                          </p>
                        </div>
                      </label>

                      {inds.length > 0 && (
                        <div style={{ paddingLeft: 28 }}>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            style={{ padding: '2px 6px', fontSize: 12, color: 'var(--teal)' }}
                            onClick={() =>
                              setExpandedInd((prev) => ({ ...prev, [oa.oa_code]: !prev[oa.oa_code] }))
                            }
                          >
                            {showInds ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                            <span>
                              {showInds ? 'Ocultar' : 'Ver'} {inds.length} indicador
                              {inds.length === 1 ? '' : 'es'} de evaluación
                            </span>
                          </button>
                          {showInds && (
                            <ul style={{ margin: '6px 0 2px', paddingLeft: 18, fontSize: 12.5, color: 'var(--ink-secondary)', display: 'flex', flexDirection: 'column', gap: 4 }}>
                              {inds.map((ind) => (
                                <li key={ind.id}>
                                  <strong>{ind.indicator_number}.</strong> {ind.texto}
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
                {visibleObjectives.length === 0 && (
                  <p style={{ color: 'var(--ink-muted)', fontSize: 13.5, padding: 12 }}>
                    No hay objetivos de tipo &ldquo;{TIPO_LABEL[tipoFiltro] ?? tipoFiltro}&rdquo; en este curso.
                  </p>
                )}
              </div>
            )}
          </div>

          <div className="form-grid">
            <div>
              <label className="field-label" htmlFor="inp-horas">
                Horas pedagógicas (opcional, 45 min c/u)
              </label>
              <input
                id="inp-horas"
                type="number"
                min={1}
                max={200}
                className="input"
                placeholder="Vacío = el modelo propone una duración"
                value={horasPedagogicas}
                onChange={(e) => setHorasPedagogicas(e.target.value)}
              />
            </div>
            <div>
              <label className="field-label" htmlFor="inp-ejercicios">
                Ejercicios por OA en Etapa 3 (opcional)
              </label>
              <input
                id="inp-ejercicios"
                type="number"
                min={1}
                className="input"
                placeholder="Ej. 4"
                value={ejerciciosPorOa}
                onChange={(e) => setEjerciciosPorOa(e.target.value)}
              />
            </div>
            <div className="col-span-2">
              <label className="field-label" htmlFor="inp-producto">
                Producto final (opcional)
              </label>
              <input
                id="inp-producto"
                type="text"
                className="input"
                placeholder="Vacío = el modelo propone el producto evaluable con rúbrica"
                value={producto}
                onChange={(e) => setProducto(e.target.value)}
              />
            </div>
            <div>
              <label className="field-label" htmlFor="inp-contexto">
                Contexto del curso (opcional)
              </label>
              <textarea
                id="inp-contexto"
                className="textarea"
                placeholder="Ej. Curso heterogéneo, énfasis en trabajo colaborativo sin dispositivos personales."
                value={contexto}
                onChange={(e) => setContexto(e.target.value)}
              />
            </div>
            <div>
              <label className="field-label" htmlFor="inp-recursos">
                Recursos disponibles (opcional)
              </label>
              <textarea
                id="inp-recursos"
                className="textarea"
                value={recursos}
                onChange={(e) => setRecursos(e.target.value)}
              />
            </div>
          </div>

          <div className="form-grid">
            <label className="toggle-row">
              <div>
                <div style={{ fontWeight: 600, fontSize: 14 }}>Incluir figuras vectoriales (incluir_figuras)</div>
                <div className="field-hint">
                  Habilita gráfico cartesiano, diagrama, figura geométrica y balanza en el schema y Word.
                </div>
              </div>
              <input
                type="checkbox"
                checked={incluirFiguras}
                onChange={(e) => setIncluirFiguras(e.target.checked)}
              />
            </label>

            <label className="toggle-row">
              <div>
                <div style={{ fontWeight: 600, fontSize: 14 }}>Revisión docente y solucionario</div>
                <div className="field-hint">
                  Genera matriz de cobertura OA, alertas, solucionario completo y Word docente separado.
                </div>
              </div>
              <input
                type="checkbox"
                checked={incluirRevision}
                onChange={(e) => setIncluirRevision(e.target.checked)}
              />
            </label>
          </div>

          {providerSelectorBar}

          {errorMsg && (
            <div className="notice notice-error" role="alert">
              <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 2 }} />
              <span>{errorMsg}</span>
            </div>
          )}

          {validationRes && (
            <div className="notice notice-success">
              <CheckCircle2 size={17} style={{ flexShrink: 0, marginTop: 2 }} />
              <div className="stack-sm">
                <div>
                  <strong>
                    {validationRes.mode === 'preparar'
                      ? 'Solicitud preparada y guardada en Mis Rutas (sin llamar a la IA).'
                      : 'Entrada, OA, indicadores y fuentes curriculares válidos (sin llamadas a la IA).'}
                  </strong>
                </div>
                <div style={{ fontSize: 13 }}>
                  Fuentes: {validationRes.fuentes_curriculares.map((f) => f.id).join(', ')} ·{' '}
                  Contexto: {validationRes.caracteres_contexto.toLocaleString('es-CL')} caracteres ·{' '}
                  Campos por proponer: {validationRes.campos_por_proponer.join(', ') || 'ninguno'}.
                </div>
                {validationRes.savedId && (
                  <div className="row-wrap">
                    <Link href={`/rutas/${validationRes.savedId}`} className="btn btn-secondary btn-sm">
                      Abrir solicitud guardada
                    </Link>
                  </div>
                )}
              </div>
            </div>
          )}

          {progress && (
            <div className="progress-panel">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
                <div className="row-wrap">
                  {progress.phase === 'generando' || progress.phase === 'iniciando' || progress.phase === 'validando' ? (
                    <Loader2 size={16} className="spin" />
                  ) : progress.phase === 'completado' ? (
                    <CheckCircle2 size={16} color="var(--forest)" />
                  ) : (
                    <AlertCircle size={16} color="var(--danger)" />
                  )}
                  <strong>
                    {progress.phase === 'iniciando' && 'Preparando solicitud estructurada…'}
                    {progress.phase === 'generando' &&
                      `Generando ruta con ${activeProviderInfo.name} (${effectiveModel})…`}
                    {progress.phase === 'validando' && 'Validando schema, tiempos, figuras y solucionario…'}
                    {progress.phase === 'completado' && (progress.message ?? '¡Completado!')}
                    {progress.phase === 'error' && 'Error durante la generación'}
                  </strong>
                </div>
                <span className="mono" style={{ fontSize: 12 }}>
                  {(progress.elapsedMs / 1000).toFixed(1)} s · ~{progress.estimatedTokens.toLocaleString('es-CL')} tokens sal.
                </span>
              </div>
              <div className="progress-bar-track">
                <div
                  className="progress-bar-fill"
                  style={{
                    width:
                      progress.phase === 'completado'
                        ? '100%'
                        : progress.phase === 'validando'
                          ? '92%'
                          : `${Math.min(85, Math.max(8, Math.round(progress.chars / 350)))}%`,
                  }}
                />
              </div>
              {progress.routeId && progress.phase === 'error' && (
                <div style={{ marginTop: 10 }}>
                  <Link href={`/rutas/${progress.routeId}`} className="btn btn-secondary btn-sm">
                    Ver detalle del error guardado
                  </Link>
                </div>
              )}
            </div>
          )}

          <div className="row-wrap" style={{ justifyContent: 'flex-end', paddingTop: 6, borderTop: '1px solid var(--border)' }}>
            <button
              type="button"
              className="btn btn-secondary"
              disabled={busyMode !== null}
              onClick={() => handleValidate('validar', false)}
            >
              {busyMode === 'validar' ? <Loader2 size={15} className="spin" /> : <ShieldCheck size={15} />}
              <span>Validar sin API</span>
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              disabled={busyMode !== null}
              onClick={() => handleValidate('preparar', true)}
            >
              {busyMode === 'preparar' ? <Loader2 size={15} className="spin" /> : <FileText size={15} />}
              <span>Preparar y guardar solicitud</span>
            </button>
            <button
              type="button"
              className="btn btn-primary"
              disabled={busyMode !== null}
              onClick={handleGenerate}
            >
              {busyMode === 'generar' ? <Loader2 size={15} className="spin" /> : <Sparkles size={15} />}
              <span>Generar con IA</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="surface surface-pad stack-lg">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
            <div>
              <h2 style={{ fontFamily: 'var(--font-serif)', fontSize: 22 }}>Importación por lote CSV / XLSX</h2>
              <p style={{ fontSize: 13.5, color: 'var(--ink-secondary)', marginTop: 3 }}>
                Valida columnas contra <code>schema_entrada.json</code> (v1.7.0), rechaza fórmulas en Excel y verifica cada OA oficial e indicador en Supabase.
              </p>
            </div>
            <div className="row-wrap">
              <a href="/api/templates?formato=csv" className="btn btn-secondary btn-sm">
                <Download size={13} />
                <span>Plantilla CSV</span>
              </a>
              <a href="/api/templates?formato=xlsx" className="btn btn-secondary btn-sm">
                <Download size={13} />
                <span>Plantilla XLSX</span>
              </a>
            </div>
          </div>

          <div className="form-grid-3">
            <div>
              <label className="field-label" htmlFor="batch-file">
                Archivo CSV o XLSX
              </label>
              <label htmlFor="batch-file" className="btn btn-secondary" style={{ width: '100%', borderStyle: 'dashed' }}>
                <Upload size={15} />
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {batchFile ? batchFile.name : 'Elegir archivo…'}
                </span>
              </label>
              <input
                id="batch-file"
                type="file"
                accept=".csv,.xlsx"
                style={{ display: 'none' }}
                onChange={(e) => {
                  const f = e.target.files?.[0] ?? null;
                  setBatchFile(f);
                  if (f && !batchName) setBatchName(f.name.replace(/\.(csv|xlsx)$/i, ''));
                  setBatchPreview([]);
                  setBatchId(null);
                  setBatchStatuses([]);
                  setBatchError(null);
                }}
              />
            </div>
            <div>
              <label className="field-label" htmlFor="batch-sheet">
                Hoja de Excel (solo XLSX)
              </label>
              <input
                id="batch-sheet"
                type="text"
                className="input"
                value={batchSheet}
                onChange={(e) => setBatchSheet(e.target.value)}
              />
            </div>
            <div>
              <label className="field-label" htmlFor="batch-name">
                Nombre del lote
              </label>
              <input
                id="batch-name"
                type="text"
                className="input"
                placeholder="Ej. Planificación Marzo 2026"
                value={batchName}
                onChange={(e) => setBatchName(e.target.value)}
              />
            </div>
          </div>

          <div className="form-grid">
            <label className="toggle-row">
              <div>
                <div style={{ fontWeight: 600, fontSize: 14 }}>Incluir revisión docente en todo el lote</div>
                <div className="field-hint">Solucionario, cobertura OA, alertas y Word docente.</div>
              </div>
              <input
                type="checkbox"
                checked={incluirRevision}
                onChange={(e) => setIncluirRevision(e.target.checked)}
              />
            </label>
            <label className="toggle-row">
              <div>
                <div style={{ fontWeight: 600, fontSize: 14 }}>Continuar si una fila falla (--continuar)</div>
                <div className="field-hint">Si se desactiva, el lote se detiene ante el primer error.</div>
              </div>
              <input
                type="checkbox"
                checked={batchContinuar}
                onChange={(e) => setBatchContinuar(e.target.checked)}
              />
            </label>
          </div>

          {providerSelectorBar}

          {batchError && (
            <div className="notice notice-error">
              <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 2 }} />
              <span>{batchError}</span>
            </div>
          )}

          <div className="row-wrap">
            <button
              type="button"
              className="btn btn-secondary"
              disabled={batchLoading || batchRunning}
              onClick={() => handleBatchUpload(false)}
            >
              {batchLoading ? <Loader2 size={15} className="spin" /> : <ShieldCheck size={15} />}
              <span>Validar planilla</span>
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              disabled={batchLoading || batchRunning}
              onClick={() => handleBatchUpload(true)}
            >
              {batchLoading ? <Loader2 size={15} className="spin" /> : <FileSpreadsheet size={15} />}
              <span>Preparar lote sin API</span>
            </button>
            {batchId && (
              <button
                type="button"
                className="btn btn-primary"
                disabled={batchRunning}
                onClick={handleRunBatch}
              >
                {batchRunning ? <Loader2 size={15} className="spin" /> : <Play size={15} />}
                <span>
                  Generar lote ({activeProviderInfo.shortName}: {effectiveModel})
                </span>
              </button>
            )}
          </div>

          {batchPreview.length > 0 && (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Asignatura / Curso</th>
                    <th>OA</th>
                    <th>Figuras</th>
                    <th>Horas</th>
                    <th>Contexto</th>
                    <th>Estado</th>
                  </tr>
                </thead>
                <tbody>
                  {batchPreview.map((r) => {
                    const st = batchStatuses.find((s) => s.id_ruta === r.id_ruta);
                    return (
                      <tr key={r.id_ruta}>
                        <td className="mono" style={{ fontWeight: 600 }}>
                          {r.id_ruta}
                        </td>
                        <td>
                          {r.asignatura} · {r.curso}
                        </td>
                        <td>
                          <div className="row-wrap">
                            {r.objetivos.map((o) => (
                              <span key={o.id} className="mono" style={{ fontSize: 12 }}>
                                {o.codigo ?? o.id}
                              </span>
                            ))}
                          </div>
                        </td>
                        <td>{r.incluir_figuras ? 'SI' : 'NO'}</td>
                        <td>{r.horas_pedagogicas ?? 'auto'}</td>
                        <td className="mono" style={{ fontSize: 12 }}>
                          {r.caracteres_contexto.toLocaleString('es-CL')} car.
                        </td>
                        <td>
                          {st ? (
                            <div>
                              <span className={`badge badge-${st.estado === 'pendiente' ? 'preparado' : st.estado}`}>
                                {st.estado}
                              </span>
                              {st.routeId && st.estado === 'completado' && (
                                <Link href={`/rutas/${st.routeId}`} style={{ marginLeft: 8, color: 'var(--teal)', fontSize: 12.5 }}>
                                  Abrir
                                </Link>
                              )}
                              {st.error && (
                                <div style={{ color: 'var(--danger)', fontSize: 12, marginTop: 3 }}>
                                  {st.error}
                                </div>
                              )}
                            </div>
                          ) : (
                            <span className="badge badge-validado">Válida</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default function NewRouteStudio(props: NewRouteStudioProps) {
  return (
    <Suspense fallback={<div className="surface surface-pad">Cargando estudio de creación…</div>}>
      <StudioInner {...props} />
    </Suspense>
  );
}
