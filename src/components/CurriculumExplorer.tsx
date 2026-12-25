'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { ExternalLink, FilePlus2, Search } from 'lucide-react';
import type { UnidadCurricular } from '@/lib/engine/types';

export interface ExplorerCourse {
  id: string;
  asignatura: string;
  curso: string;
  prefijo: string;
  programa_id: string;
  base_id: string;
  unidades: UnidadCurricular[];
}

export interface ExplorerDoc {
  id: string;
  titulo: string;
  url: string;
  edicion: string;
  sha256_pdf: string;
  observaciones: string[];
  fecha_repositorio: string;
}

export interface ExplorerObjective {
  id: number;
  course_id: string;
  oa_number: number;
  oa_code: string;
  texto: string;
  unidades: number[];
  paginas_bases: number[];
}

export default function CurriculumExplorer({
  courses,
  documents,
  objectives,
}: {
  courses: ExplorerCourse[];
  documents: ExplorerDoc[];
  objectives: ExplorerObjective[];
}) {
  const [selectedCourseId, setSelectedCourseId] = useState(
    courses.find((c) => c.id === 'matematica_1-medio')?.id ?? courses[0]?.id ?? ''
  );
  const [search, setSearch] = useState('');

  const courseMap = useMemo(() => new Map(courses.map((c) => [c.id, c])), [courses]);
  const docMap = useMemo(() => new Map(documents.map((d) => [d.id, d])), [documents]);

  const activeCourse = courseMap.get(selectedCourseId) ?? null;

  const filteredObjectives = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (q) {
      return objectives.filter(
        (o) =>
          o.oa_code.toLowerCase().includes(q) ||
          o.texto.toLowerCase().includes(q)
      );
    }
    return objectives.filter((o) => o.course_id === selectedCourseId);
  }, [objectives, search, selectedCourseId]);

  const programaDoc = activeCourse ? docMap.get(activeCourse.programa_id) : undefined;
  const baseDoc = activeCourse ? docMap.get(activeCourse.base_id) : undefined;

  return (
    <div className="stack-lg">
      <div className="page-header">
        <div>
          <h1 className="page-title">Explorador Curricular MINEDUC</h1>
          <p className="page-subtitle">
            Consulta los 12 cursos disponibles (7° básico a 2° medio), 257 Objetivos de Aprendizaje oficiales, unidades, horas de referencia y trazabilidad SHA-256 de los PDF.
          </p>
        </div>
      </div>

      <div className="surface surface-pad stack-md">
        <div className="toolbar" style={{ marginBottom: 0 }}>
          <div className="search-wrap">
            <Search size={16} className="search-icon" />
            <input
              type="text"
              className="input input-search"
              placeholder="Buscar OA en todos los cursos (ej. productos notables, fuentes, narración)…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <select
            className="select"
            style={{ width: 'auto', minWidth: 280 }}
            value={selectedCourseId}
            onChange={(e) => {
              setSelectedCourseId(e.target.value);
              setSearch('');
            }}
          >
            {courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.asignatura} · {c.curso} ({c.prefijo})
              </option>
            ))}
          </select>
        </div>
      </div>

      {!search.trim() && activeCourse && (
        <div className="form-grid">
          <div className="surface surface-pad stack-sm">
            <h2 style={{ fontFamily: 'var(--font-serif)', fontSize: 20 }}>
              Unidades de referencia ({activeCourse.curso})
            </h2>
            <p className="field-hint" style={{ marginTop: 0 }}>
              Las horas indicadas corresponden a la unidad completa, no necesariamente a una sola ruta.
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
            {[programaDoc, baseDoc].filter((d): d is ExplorerDoc => Boolean(d)).map((doc) => (
              <div key={doc.id} style={{ padding: 12, background: 'var(--bg-paper)', border: '1px solid var(--border)', borderRadius: 6 }}>
                <div style={{ fontWeight: 600, fontSize: 14 }}>{doc.titulo}</div>
                <div style={{ fontSize: 12.5, color: 'var(--ink-secondary)', marginTop: 3 }}>
                  {doc.edicion} · Índice: {doc.fecha_repositorio}
                </div>
                <div className="mono" style={{ fontSize: 11.5, color: 'var(--ink-muted)', marginTop: 4, wordBreak: 'break-all' }}>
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
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 5, marginTop: 6, fontSize: 12.5, color: 'var(--teal)', fontWeight: 600 }}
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
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
          <h2 style={{ fontFamily: 'var(--font-serif)', fontSize: 22 }}>
            {search.trim()
              ? `Resultados de búsqueda (${filteredObjectives.length})`
              : `Objetivos de Aprendizaje · ${activeCourse?.asignatura} ${activeCourse?.curso}`}
          </h2>
        </div>

        {filteredObjectives.length === 0 ? (
          <div className="empty-state">
            <h3>Sin coincidencias</h3>
            <p>Intenta con otra palabra clave o código OA.</p>
          </div>
        ) : (
          <div className="stack-sm">
            {filteredObjectives.map((oa) => {
              const c = courseMap.get(oa.course_id);
              return (
                <div
                  key={`${oa.course_id}-${oa.oa_number}`}
                  style={{
                    padding: '15px 17px',
                    border: '1px solid var(--border)',
                    borderRadius: 'var(--radius-sm)',
                    background: 'var(--bg-paper)',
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
                      {c && (
                        <span style={{ fontSize: 12.5, color: 'var(--ink-secondary)' }}>
                          {c.asignatura} · {c.curso}
                        </span>
                      )}
                      <span className="mono" style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>
                        Unidades: {oa.unidades.join(', ')} · Bases pág.: {oa.paginas_bases.join(', ')}
                      </span>
                    </div>
                    <p style={{ fontSize: 14, whiteSpace: 'pre-line', color: 'var(--ink)' }}>
                      {oa.texto}
                    </p>
                  </div>
                  <Link
                    href={`/nueva?curso_id=${encodeURIComponent(oa.course_id)}&oa=${encodeURIComponent(oa.oa_code)}`}
                    className="btn btn-primary btn-sm"
                  >
                    <FilePlus2 size={14} />
                    <span>Crear ruta con este OA</span>
                  </Link>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
