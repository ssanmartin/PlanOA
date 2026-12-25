'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  ExternalLink,
  FilePlus2,
  Loader2,
  Search,
} from 'lucide-react';
import type {
  CursoCatalogo,
  IndicadorCurricular,
  ObjetivoCatalogo,
} from '@/lib/engine/types';

export interface ExplorerDoc {
  id: string;
  titulo: string;
  url: string;
  edicion: string;
  sha256_pdf: string;
  observaciones: string[];
  fecha_repositorio: string;
}

export interface ExplorerTotals {
  courses: number;
  documents: number;
  objectives: number;
  indicators: number;
}

const TIPO_LABEL: Record<string, string> = {
  conocimiento: 'Conocimiento',
  habilidad: 'Habilidad',
  actitud: 'Actitud',
};

const ALCANCE_LABEL: Record<string, string> = {
  objective: 'Objetivo',
  mixed: 'Mixto',
  unit: 'Unidad',
};

export default function CurriculumExplorer({
  courses,
  documents,
  totals,
  initialCourseId,
  initialObjectives,
}: {
  courses: CursoCatalogo[];
  documents: ExplorerDoc[];
  totals: ExplorerTotals;
  initialCourseId: string;
  initialObjectives: ObjetivoCatalogo[];
}) {
  const [ciclo, setCiclo] = useState('');
  const [plan, setPlan] = useState('');
  const [tipoFiltro, setTipoFiltro] = useState('');
  const [selectedCourseId, setSelectedCourseId] = useState(initialCourseId);
  const [search, setSearch] = useState('');
  const [searchIndicators, setSearchIndicators] = useState(true);

  const [objectives, setObjectives] = useState<ObjetivoCatalogo[]>(initialObjectives);
  const [loading, setLoading] = useState(false);
  const [expandedOaIds, setExpandedOaIds] = useState<Record<number, boolean>>({});
  const [isInitialMount, setIsInitialMount] = useState(true);

  const courseMap = useMemo(() => new Map(courses.map((c) => [c.id, c])), [courses]);
  const docMap = useMemo(() => new Map(documents.map((d) => [d.id, d])), [documents]);

  const filteredCourses = useMemo(() => {
    return courses.filter(
      (c) => (!ciclo || c.ciclo === ciclo) && (!plan || c.plan === plan)
    );
  }, [courses, ciclo, plan]);

  // Keep selectedCourseId valid when ciclo/plan filters change
  useEffect(() => {
    if (!search.trim() && filteredCourses.length > 0 && !filteredCourses.some((c) => c.id === selectedCourseId)) {
      setSelectedCourseId(filteredCourses[0].id);
    }
  }, [filteredCourses, selectedCourseId, search]);

  useEffect(() => {
    if (isInitialMount) {
      setIsInitialMount(false);
      return;
    }

    const q = search.trim();
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const params = new URLSearchParams();
        params.set('include_indicators', 'true');
        if (q) {
          params.set('q', q);
          if (searchIndicators) params.set('search_indicators', 'true');
          if (ciclo) params.set('ciclo', ciclo);
          if (plan) params.set('plan', plan);
        } else if (selectedCourseId) {
          params.set('course_id', selectedCourseId);
        }
        if (tipoFiltro) params.set('tipo_objetivo', tipoFiltro);

        const res = await fetch(`/api/curriculum?${params.toString()}`);
        const data = await res.json();
        if (res.ok && Array.isArray(data.objectives)) {
          setObjectives(data.objectives as ObjetivoCatalogo[]);
        }
      } catch {
        // Keep previous objectives on transient error
      } finally {
        setLoading(false);
      }
    }, q ? 280 : 0);

    return () => clearTimeout(timer);
  }, [selectedCourseId, search, searchIndicators, ciclo, plan, tipoFiltro, isInitialMount]);

  const activeCourse = courseMap.get(selectedCourseId) ?? null;
  const programaDoc = activeCourse?.programa_id ? docMap.get(activeCourse.programa_id) : undefined;
  const baseDoc = activeCourse?.base_id ? docMap.get(activeCourse.base_id) : undefined;

  function toggleIndicators(oaId: number) {
    setExpandedOaIds((prev) => ({ ...prev, [oaId]: !prev[oaId] }));
  }

  return (
    <div className="stack-lg">
      <div className="page-header">
        <div>
          <h1 className="page-title">Explorador Curricular MINEDUC</h1>
          <p className="page-subtitle">
            Catálogo completo de 1° Básico a 4° Medio con Objetivos de Aprendizaje oficiales e Indicadores de Evaluación vinculados a sus fuentes del Currículo Nacional.
          </p>
        </div>
      </div>

      <div className="summary-grid">
        <div className="summary-item">
          <div className="summary-label">Cursos / Asignaturas</div>
          <div className="summary-value">{totals.courses.toLocaleString('es-CL')}</div>
        </div>
        <div className="summary-item">
          <div className="summary-label">Objetivos de aprendizaje</div>
          <div className="summary-value" style={{ color: 'var(--teal)' }}>
            {totals.objectives.toLocaleString('es-CL')}
          </div>
        </div>
        <div className="summary-item">
          <div className="summary-label">Indicadores de evaluación</div>
          <div className="summary-value" style={{ color: 'var(--forest)' }}>
            {totals.indicators.toLocaleString('es-CL')}
          </div>
        </div>
        <div className="summary-item">
          <div className="summary-label">Programas PDF indexados</div>
          <div className="summary-value">{totals.documents.toLocaleString('es-CL')}</div>
        </div>
      </div>

      <div className="surface surface-pad stack-md">
        <div className="toolbar" style={{ marginBottom: 0 }}>
          <div className="search-wrap">
            <Search size={16} className="search-icon" />
            <input
              type="text"
              className="input input-search"
              placeholder="Buscar OA o indicadores (ej. fotosíntesis, productos notables, democracia)…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <label
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              fontSize: 13,
              color: 'var(--ink-secondary)',
              whiteSpace: 'nowrap',
              cursor: 'pointer',
            }}
          >
            <input
              type="checkbox"
              checked={searchIndicators}
              onChange={(e) => setSearchIndicators(e.target.checked)}
              style={{ accentColor: 'var(--teal)' }}
            />
            <span>Incluir indicadores</span>
          </label>
        </div>

        <div className="form-grid-4">
          <div>
            <label className="field-label" htmlFor="exp-ciclo">
              Ciclo
            </label>
            <select
              id="exp-ciclo"
              className="select"
              value={ciclo}
              onChange={(e) => setCiclo(e.target.value)}
            >
              <option value="">Todos (1°B – 4°M)</option>
              <option value="Básica">Básica (1° – 8°)</option>
              <option value="Media">Media (1° – 4°)</option>
            </select>
          </div>
          <div>
            <label className="field-label" htmlFor="exp-plan">
              Plan
            </label>
            <select
              id="exp-plan"
              className="select"
              value={plan}
              onChange={(e) => setPlan(e.target.value)}
            >
              <option value="">Todos los planes</option>
              <option value="plan_comun">Plan Común</option>
              <option value="plan_diferenciado_hc">Plan Diferenciado HC</option>
            </select>
          </div>
          <div>
            <label className="field-label" htmlFor="exp-curso">
              Curso y Asignatura
            </label>
            <select
              id="exp-curso"
              className="select"
              value={selectedCourseId}
              onChange={(e) => {
                setSelectedCourseId(e.target.value);
                setSearch('');
              }}
            >
              {filteredCourses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.curso} · {c.asignatura}
                  {c.plan === 'plan_diferenciado_hc' ? ' (HC)' : ''}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="field-label" htmlFor="exp-tipo">
              Tipo de objetivo
            </label>
            <select
              id="exp-tipo"
              className="select"
              value={tipoFiltro}
              onChange={(e) => setTipoFiltro(e.target.value)}
            >
              <option value="">Todos los tipos</option>
              <option value="conocimiento">Conocimiento</option>
              <option value="habilidad">Habilidad</option>
              <option value="actitud">Actitud</option>
            </select>
          </div>
        </div>
      </div>

      {!search.trim() && activeCourse && activeCourse.tiene_programa_pdf && (
        <div className="form-grid">
          <div className="surface surface-pad stack-sm">
            <h2 style={{ fontFamily: 'var(--font-serif)', fontSize: 20 }}>
              Unidades de referencia ({activeCourse.curso})
            </h2>
            <p className="field-hint" style={{ marginTop: 0 }}>
              Las horas corresponden al programa PDF completo de la unidad, no a una sola ruta.
            </p>
            <div className="table-wrap" style={{ marginTop: 6 }}>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Unidad</th>
                    <th>Horas ped.</th>
                    <th>OA incluidos</th>
                  </tr>
                </thead>
                <tbody>
                  {activeCourse.unidades.map((u) => (
                    <tr key={u.numero}>
                      <td style={{ fontWeight: 600 }}>{u.nombre}</td>
                      <td>{u.horas_pedagogicas_unidad} h</td>
                      <td className="mono" style={{ fontSize: 12 }}>
                        {u.oa_numeros.join(', ')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="surface surface-pad stack-md">
            <h2 style={{ fontFamily: 'var(--font-serif)', fontSize: 20 }}>
              Fuentes PDF y trazabilidad
            </h2>
            {[programaDoc, baseDoc]
              .filter((d): d is ExplorerDoc => Boolean(d))
              .map((doc) => (
                <div
                  key={doc.id}
                  style={{
                    padding: 12,
                    background: 'var(--bg-paper)',
                    border: '1px solid var(--border)',
                    borderRadius: 6,
                  }}
                >
                  <div style={{ fontWeight: 600, fontSize: 14 }}>{doc.titulo}</div>
                  <div style={{ fontSize: 12.5, color: 'var(--ink-secondary)', marginTop: 3 }}>
                    {doc.edicion} · Índice: {doc.fecha_repositorio}
                  </div>
                  <div
                    className="mono"
                    style={{
                      fontSize: 11.5,
                      color: 'var(--ink-muted)',
                      marginTop: 4,
                      wordBreak: 'break-all',
                    }}
                  >
                    SHA-256 PDF: {doc.sha256_pdf}
                  </div>
                  {doc.observaciones?.length > 0 && (
                    <div className="notice notice-warn" style={{ marginTop: 8, fontSize: 12.5 }}>
                      {doc.observaciones.join(' ')}
                    </div>
                  )}
                  <a
                    href={doc.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 5,
                      marginTop: 6,
                      fontSize: 12.5,
                      color: 'var(--teal)',
                      fontWeight: 600,
                    }}
                  >
                    <span>Fuente oficial MINEDUC</span>
                    <ExternalLink size={12} />
                  </a>
                </div>
              ))}
          </div>
        </div>
      )}

      <div className="surface surface-pad stack-md">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <h2 style={{ fontFamily: 'var(--font-serif)', fontSize: 22 }}>
            {search.trim()
              ? `Resultados de búsqueda (${objectives.length})`
              : `${activeCourse?.asignatura ?? ''} · ${activeCourse?.curso ?? ''} (${objectives.length} OA)`}
          </h2>
          {loading && (
            <span className="row-wrap" style={{ fontSize: 13, color: 'var(--ink-muted)' }}>
              <Loader2 size={14} className="spin" />
              <span>Actualizando…</span>
            </span>
          )}
        </div>

        {!loading && objectives.length === 0 ? (
          <div className="empty-state">
            <h3>Sin coincidencias</h3>
            <p>Intenta con otra palabra clave, quita filtros o cambia el curso.</p>
          </div>
        ) : (
          <div className="stack-sm">
            {objectives.map((oa) => {
              const c = courseMap.get(oa.course_id);
              const indicadores: IndicadorCurricular[] = oa.indicadores ?? [];
              const isOpen = Boolean(expandedOaIds[oa.id]);
              return (
                <div
                  key={oa.id}
                  style={{
                    padding: '15px 17px',
                    border: '1px solid var(--border)',
                    borderRadius: 'var(--radius-sm)',
                    background: 'var(--bg-paper)',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      gap: 16,
                      flexWrap: 'wrap',
                      alignItems: 'flex-start',
                    }}
                  >
                    <div style={{ flex: 1, minWidth: 260 }}>
                      <div className="row-wrap" style={{ marginBottom: 6 }}>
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
                        {oa.estado_curricular === 'propuesta' && (
                          <span className="badge badge-generando">Propuesta</span>
                        )}
                        {oa.eje_nucleo && (
                          <span style={{ fontSize: 12.5, color: 'var(--ink-secondary)', fontWeight: 500 }}>
                            {oa.eje_nucleo}
                          </span>
                        )}
                        {c && (
                          <span style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                            · {c.curso} ({c.asignatura})
                          </span>
                        )}
                      </div>

                      <p style={{ fontSize: 14, whiteSpace: 'pre-line', color: 'var(--ink)' }}>
                        {oa.texto}
                      </p>

                      <div className="row-wrap" style={{ marginTop: 9, fontSize: 12 }}>
                        {oa.external_oa_id && (
                          <span className="mono" style={{ color: 'var(--ink-muted)', fontSize: 11.5 }}>
                            {oa.external_oa_id}
                          </span>
                        )}
                        {oa.fuente_oa && (
                          <a
                            href={oa.fuente_oa}
                            target="_blank"
                            rel="noopener noreferrer"
                            style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: 'var(--teal)', fontWeight: 600 }}
                          >
                            <span>Fuente OA</span>
                            <ExternalLink size={11} />
                          </a>
                        )}
                        {indicadores.length > 0 && (
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => toggleIndicators(oa.id)}
                          >
                            {isOpen ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                            <span>
                              {isOpen ? 'Ocultar' : 'Ver'} {indicadores.length} indicador
                              {indicadores.length === 1 ? '' : 'es'} de evaluación
                            </span>
                          </button>
                        )}
                      </div>
                    </div>

                    <Link
                      href={`/nueva?curso_id=${encodeURIComponent(oa.course_id)}&oa=${encodeURIComponent(oa.oa_code)}`}
                      className="btn btn-primary btn-sm"
                    >
                      <FilePlus2 size={14} />
                      <span>Crear ruta con este OA</span>
                    </Link>
                  </div>

                  {isOpen && indicadores.length > 0 && (
                    <div
                      style={{
                        marginTop: 12,
                        paddingTop: 12,
                        borderTop: '1px solid var(--border)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 8,
                      }}
                    >
                      {indicadores.map((ind) => (
                        <div
                          key={ind.id}
                          style={{
                            display: 'flex',
                            gap: 10,
                            padding: '8px 11px',
                            background: 'var(--bg-surface)',
                            border: '1px solid var(--border)',
                            borderRadius: 6,
                            fontSize: 13.5,
                            alignItems: 'flex-start',
                          }}
                        >
                          <span
                            className="mono"
                            style={{ fontWeight: 700, color: 'var(--teal)', minWidth: 24, fontSize: 12 }}
                          >
                            {ind.indicator_number}.
                          </span>
                          <div style={{ flex: 1 }}>
                            <span>{ind.texto}</span>
                            <div className="row-wrap" style={{ marginTop: 4 }}>
                              <span className="badge badge-borrador" style={{ fontSize: 11 }}>
                                Alcance: {ALCANCE_LABEL[ind.alcance] ?? ind.alcance}
                              </span>
                              <a
                                href={ind.fuente_indicadores}
                                target="_blank"
                                rel="noopener noreferrer"
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: 3,
                                  fontSize: 11.5,
                                  color: 'var(--teal)',
                                }}
                              >
                                <span>Programa PDF</span>
                                <ExternalLink size={10} />
                              </a>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
