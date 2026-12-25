'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import {
  AlertCircle,
  Download,
  ExternalLink,
  FileJson,
  FilePlus2,
  Loader2,
  Search,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { ObjetivoEntrada } from '@/lib/engine/types';

export interface RouteSummary {
  id: string;
  batch_id: string | null;
  id_ruta: string;
  asignatura: string;
  curso: string;
  titulo: string | null;
  estado: 'borrador' | 'validado' | 'preparado' | 'generando' | 'completado' | 'error';
  incluir_figuras: boolean;
  incluir_revision_docente: boolean;
  proveedor?: string;
  modelo: string | null;
  version: string;
  minutos_totales: number | null;
  es_demo: boolean;
  validacion_avisos: string[];
  error_detalle: string | null;
  objetivos_aprendizaje: ObjetivoEntrada[];
  created_at: string;
}

export interface BatchSummary {
  id: string;
  nombre: string;
  source_filename: string | null;
  total_rows: number;
  completed_rows: number;
  failed_rows: number;
  incluir_revision_docente: boolean;
  proveedor?: string;
  modelo: string;
  estado: string;
  created_at: string;
}

const ESTADO_LABELS: Record<string, string> = {
  completado: 'Completada',
  preparado: 'Preparada',
  validado: 'Validada',
  generando: 'Generando',
  error: 'Con error',
  borrador: 'Borrador',
  procesando: 'Procesando',
  completado_con_errores: 'Parcial',
};

export default function RoutesDashboard({
  initialRoutes,
  initialBatches,
}: {
  initialRoutes: RouteSummary[];
  initialBatches: BatchSummary[];
}) {
  const router = useRouter();
  const [routes, setRoutes] = useState<RouteSummary[]>(initialRoutes);
  const [search, setSearch] = useState('');
  const [filterEstado, setFilterEstado] = useState('');
  const [filterAsignatura, setFilterAsignatura] = useState('');
  const [demoLoading, setDemoLoading] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [bannerError, setBannerError] = useState<string | null>(null);

  const [showImportModal, setShowImportModal] = useState(false);
  const [importJsonText, setImportJsonText] = useState('');
  const [importLoading, setImportLoading] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);

  const asignaturas = useMemo(
    () => Array.from(new Set(routes.map((r) => r.asignatura))).sort(),
    [routes]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return routes.filter((r) => {
      if (filterEstado && r.estado !== filterEstado) return false;
      if (filterAsignatura && r.asignatura !== filterAsignatura) return false;
      if (!q) return true;
      const oaCodes = (r.objetivos_aprendizaje ?? []).map((o) => o.codigo ?? '').join(' ');
      return (
        r.id_ruta.toLowerCase().includes(q) ||
        (r.titulo ?? '').toLowerCase().includes(q) ||
        r.asignatura.toLowerCase().includes(q) ||
        r.curso.toLowerCase().includes(q) ||
        oaCodes.toLowerCase().includes(q)
      );
    });
  }, [routes, search, filterEstado, filterAsignatura]);

  const counts = useMemo(() => {
    return {
      total: routes.length,
      completadas: routes.filter((r) => r.estado === 'completado').length,
      preparadas: routes.filter((r) => r.estado === 'preparado' || r.estado === 'validado').length,
      lotes: initialBatches.length,
    };
  }, [routes, initialBatches]);

  async function handleLoadDemo() {
    setDemoLoading(true);
    setBannerError(null);
    try {
      const res = await fetch('/api/routes/demo', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error al cargar la ruta demo.');
      router.push(`/rutas/${data.route.id}`);
      router.refresh();
    } catch (err) {
      setBannerError((err as Error).message);
    } finally {
      setDemoLoading(false);
    }
  }

  async function handleDelete(id: string, label: string) {
    if (!window.confirm(`¿Eliminar la ruta "${label}"? Esta acción no se puede deshacer.`)) return;
    setDeletingId(id);
    setBannerError(null);
    try {
      const res = await fetch(`/api/routes/${id}`, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'No se pudo eliminar la ruta.');
      setRoutes((prev) => prev.filter((r) => r.id !== id));
    } catch (err) {
      setBannerError((err as Error).message);
    } finally {
      setDeletingId(null);
    }
  }

  async function handleImportJsonFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setImportJsonText(text);
    setImportError(null);
  }

  async function handleImportJsonSubmit(e: React.FormEvent) {
    e.preventDefault();
    setImportError(null);
    let parsed: unknown;
    try {
      parsed = JSON.parse(importJsonText);
    } catch {
      setImportError('El contenido no es un JSON válido.');
      return;
    }

    setImportLoading(true);
    try {
      const res = await fetch('/api/routes/import-json', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ paquete: parsed }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'No se pudo importar el JSON.');
      setShowImportModal(false);
      setImportJsonText('');
      router.push(`/rutas/${data.route.id}`);
      router.refresh();
    } catch (err) {
      setImportError((err as Error).message);
    } finally {
      setImportLoading(false);
    }
  }

  return (
    <div className="stack-lg">
      <div className="page-header">
        <div>
          <h1 className="page-title">Mis Rutas de Aprendizaje</h1>
          <p className="page-subtitle">
            Planifica rutas alineadas a las Bases Curriculares MINEDUC, valida su estructura y exporta guías Word con ecuaciones OMML y figuras.
          </p>
        </div>
        <div className="header-actions">
          <button type="button" className="btn btn-secondary" onClick={() => setShowImportModal(true)}>
            <FileJson size={16} />
            <span>Importar JSON → Word</span>
          </button>
          <button type="button" className="btn btn-secondary" onClick={handleLoadDemo} disabled={demoLoading}>
            {demoLoading ? <Loader2 size={16} className="spin" /> : <Sparkles size={16} />}
            <span>Cargar Ruta Demo (v1.7.0)</span>
          </button>
          <Link href="/nueva" className="btn btn-primary">
            <FilePlus2 size={16} />
            <span>Nueva Ruta</span>
          </Link>
        </div>
      </div>

      {bannerError && (
        <div className="notice notice-error">
          <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 2 }} />
          <span>{bannerError}</span>
        </div>
      )}

      <div className="summary-grid">
        <div className="summary-item">
          <div className="summary-label">Total de rutas</div>
          <div className="summary-value">{counts.total}</div>
        </div>
        <div className="summary-item">
          <div className="summary-label">Completadas</div>
          <div className="summary-value" style={{ color: 'var(--forest)' }}>{counts.completadas}</div>
        </div>
        <div className="summary-item">
          <div className="summary-label">Validadas / preparadas</div>
          <div className="summary-value" style={{ color: 'var(--teal)' }}>{counts.preparadas}</div>
        </div>
        <div className="summary-item">
          <div className="summary-label">Lotes importados</div>
          <div className="summary-value">{counts.lotes}</div>
        </div>
      </div>

      <div className="surface surface-pad">
        <div className="toolbar">
          <div className="search-wrap">
            <Search size={16} className="search-icon" />
            <input
              type="text"
              className="input input-search"
              placeholder="Buscar por código, título, asignatura, curso u OA…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <select
            className="select"
            style={{ width: 'auto', minWidth: 160 }}
            value={filterEstado}
            onChange={(e) => setFilterEstado(e.target.value)}
          >
            <option value="">Todos los estados</option>
            <option value="completado">Completada</option>
            <option value="preparado">Preparada</option>
            <option value="validado">Validada</option>
            <option value="generando">Generando</option>
            <option value="error">Con error</option>
          </select>
          <select
            className="select"
            style={{ width: 'auto', minWidth: 180 }}
            value={filterAsignatura}
            onChange={(e) => setFilterAsignatura(e.target.value)}
          >
            <option value="">Todas las asignaturas</option>
            {asignaturas.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>
        </div>

        {filtered.length === 0 ? (
          <div className="empty-state">
            <h3>{routes.length === 0 ? 'Aún no tienes rutas creadas' : 'Sin resultados para este filtro'}</h3>
            <p style={{ maxWidth: 460, margin: '0 auto 20px' }}>
              {routes.length === 0
                ? 'Crea tu primera ruta eligiendo OA oficiales del currículo MINEDUC, o carga la Ruta Demo v1.7.0 para probar ecuaciones OMML, figuras y exportación Word.'
                : 'Prueba limpiando los filtros o buscando otro término.'}
            </p>
            {routes.length === 0 && (
              <div className="row-wrap" style={{ justifyContent: 'center' }}>
                <button type="button" className="btn btn-secondary" onClick={handleLoadDemo} disabled={demoLoading}>
                  <Sparkles size={15} />
                  <span>Cargar Ruta Demo</span>
                </button>
                <Link href="/nueva" className="btn btn-primary">
                  <FilePlus2 size={15} />
                  <span>Crear Nueva Ruta</span>
                </Link>
              </div>
            )}
          </div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Ruta</th>
                  <th>Asignatura y Curso</th>
                  <th>Objetivos</th>
                  <th>Estado</th>
                  <th>Duración</th>
                  <th style={{ textAlign: 'right' }}>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <div style={{ fontWeight: 600 }}>
                        <Link href={`/rutas/${r.id}`} style={{ color: 'var(--teal)' }}>
                          {r.titulo || `Ruta ${r.id_ruta}`}
                        </Link>
                      </div>
                      <div className="row-wrap" style={{ marginTop: 4 }}>
                        <span className="mono" style={{ color: 'var(--ink-muted)', fontSize: 12 }}>
                          {r.id_ruta}
                        </span>
                        {r.es_demo && <span className="badge badge-demo">Demo</span>}
                        {r.incluir_figuras && (
                          <span style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>· Figuras</span>
                        )}
                      </div>
                    </td>
                    <td>
                      <div>{r.asignatura}</div>
                      <div style={{ fontSize: 12.5, color: 'var(--ink-muted)' }}>{r.curso}</div>
                    </td>
                    <td>
                      <div className="row-wrap">
                        {(r.objetivos_aprendizaje ?? []).map((oa) => (
                          <span key={oa.id} className="mono" style={{ fontSize: 12, background: 'var(--bg-paper-deep)', padding: '2px 7px', borderRadius: 4 }}>
                            {oa.codigo ?? oa.id}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td>
                      <span className={`badge badge-${r.estado}`}>
                        {ESTADO_LABELS[r.estado] ?? r.estado}
                      </span>
                    </td>
                    <td style={{ whiteSpace: 'nowrap', fontSize: 13.5, color: 'var(--ink-secondary)' }}>
                      {r.minutos_totales ? `${r.minutos_totales / 45} h (${r.minutos_totales} min)` : '—'}
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <div className="row-wrap" style={{ justifyContent: 'flex-end' }}>
                        <Link href={`/rutas/${r.id}`} className="btn btn-secondary btn-sm" title="Abrir ruta">
                          <ExternalLink size={13} />
                          <span>Ver</span>
                        </Link>
                        {r.estado === 'completado' && (
                          <>
                            <a
                              href={`/api/routes/${r.id}/word?tipo=estudiante`}
                              className="btn btn-secondary btn-sm"
                              title="Descargar Word del Estudiante"
                            >
                              <Download size={13} />
                              <span>Est.</span>
                            </a>
                            {r.incluir_revision_docente && (
                              <a
                                href={`/api/routes/${r.id}/word?tipo=docente`}
                                className="btn btn-secondary btn-sm"
                                title="Descargar Word Docente"
                              >
                                <Download size={13} />
                                <span>Doc.</span>
                              </a>
                            )}
                          </>
                        )}
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          style={{ color: 'var(--danger)' }}
                          disabled={deletingId === r.id}
                          onClick={() => handleDelete(r.id, r.titulo || r.id_ruta)}
                          title="Eliminar ruta"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {initialBatches.length > 0 && (
        <div className="surface surface-pad">
          <h2 style={{ fontFamily: 'var(--font-serif)', fontSize: 21, marginBottom: 14 }}>
            Lotes CSV / XLSX recientes
          </h2>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Nombre</th>
                  <th>Archivo</th>
                  <th>Progreso</th>
                  <th>Modelo</th>
                  <th>Estado</th>
                  <th>Fecha</th>
                </tr>
              </thead>
              <tbody>
                {initialBatches.map((b) => (
                  <tr key={b.id}>
                    <td style={{ fontWeight: 600 }}>{b.nombre}</td>
                    <td className="mono" style={{ color: 'var(--ink-secondary)' }}>
                      {b.source_filename ?? '—'}
                    </td>
                    <td style={{ fontSize: 13.5 }}>
                      {b.completed_rows} / {b.total_rows} completadas
                      {b.failed_rows > 0 && (
                        <span style={{ color: 'var(--danger)', marginLeft: 6 }}>
                          ({b.failed_rows} con error)
                        </span>
                      )}
                    </td>
                    <td className="mono">
                      {b.proveedor ? `${b.proveedor} / ` : ''}{b.modelo}
                    </td>
                    <td>
                      <span className={`badge badge-${b.estado}`}>
                        {ESTADO_LABELS[b.estado] ?? b.estado}
                      </span>
                    </td>
                    <td style={{ fontSize: 13, color: 'var(--ink-muted)', whiteSpace: 'nowrap' }}>
                      {new Date(b.created_at).toLocaleDateString('es-CL')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {showImportModal && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="import-json-title">
          <div className="modal">
            <div className="modal-header">
              <h2 id="import-json-title" style={{ fontFamily: 'var(--font-serif)', fontSize: 21 }}>
                Importar JSON → Word
              </h2>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShowImportModal(false)}>
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleImportJsonSubmit}>
              <div className="modal-body stack-md">
                <p style={{ fontSize: 14, color: 'var(--ink-secondary)' }}>
                  Carga un archivo <code>ruta_generada.json</code> generado previamente (con <code>entrada</code> y{' '}
                  <code>contenido</code>) para visualizarlo y exportar los documentos Word sin consumir la API.
                </p>

                {importError && (
                  <div className="notice notice-error">
                    <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 2 }} />
                    <span>{importError}</span>
                  </div>
                )}

                <div>
                  <label className="field-label" htmlFor="json-file-input">
                    Subir archivo JSON
                  </label>
                  <label
                    htmlFor="json-file-input"
                    className="btn btn-secondary"
                    style={{ width: '100%', justifyContent: 'center', borderStyle: 'dashed' }}
                  >
                    <Upload size={15} />
                    <span>Seleccionar archivo .json</span>
                  </label>
                  <input
                    id="json-file-input"
                    type="file"
                    accept=".json,application/json"
                    style={{ display: 'none' }}
                    onChange={handleImportJsonFile}
                  />
                </div>

                <div>
                  <label className="field-label" htmlFor="json-textarea">
                    O pega el JSON completo
                  </label>
                  <textarea
                    id="json-textarea"
                    className="textarea mono"
                    rows={8}
                    placeholder='{"version": "1.7.0", "entrada": {...}, "contenido": {...}}'
                    value={importJsonText}
                    onChange={(e) => setImportJsonText(e.target.value)}
                    required
                  />
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setShowImportModal(false)}>
                  Cancelar
                </button>
                <button type="submit" className="btn btn-primary" disabled={importLoading}>
                  {importLoading ? <Loader2 size={15} className="spin" /> : <FileJson size={15} />}
                  <span>Importar y abrir</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
