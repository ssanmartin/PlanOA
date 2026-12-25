'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  ClipboardCheck,
  Download,
  ExternalLink,
  FileJson,
  GraduationCap,
  Trash2,
} from 'lucide-react';
import { ActivityBlocks, ContentBlock } from '@/components/BlockRenderer';
import { ETAPAS, type LearningRouteRow } from '@/lib/engine/types';

function letra(numero: number): string {
  let n = numero;
  let resultado = '';
  while (n > 0) {
    n -= 1;
    resultado = String.fromCharCode(97 + (n % 26)) + resultado;
    n = Math.floor(n / 26);
  }
  return resultado;
}

export default function RouteViewer({ route }: { route: LearningRouteRow }) {
  const router = useRouter();
  const [tab, setTab] = useState<'estudiante' | 'docente' | 'auditoria'>('estudiante');
  const [deleting, setDeleting] = useState(false);

  const contenido = route.contenido;
  const hasRevision = Boolean(contenido?.revision_docente);

  const oaLabelMap = new Map<string, string>();
  (route.objetivos_aprendizaje ?? []).forEach((oa, idx) => {
    oaLabelMap.set(oa.id, oa.codigo ?? `Objetivo ${idx + 1}`);
  });

  const itemLabelMap = new Map<string, string>();
  if (contenido) {
    for (const [key] of ETAPAS) {
      for (const act of contenido[key].actividades) {
        itemLabelMap.set(`${act.id}::NONE`, `Actividad ${act.id}`);
        let eCount = 0;
        let pCount = 0;
        for (const b of act.contenido) {
          if (b.tipo === 'serie_ejercicios') {
            for (const ej of b.ejercicios) {
              eCount += 1;
              itemLabelMap.set(`${act.id}::${ej.id}`, `Actividad ${act.id}, ejercicio ${letra(eCount)}`);
            }
          } else if (b.tipo === 'preguntas') {
            for (const item of b.items) {
              pCount += 1;
              itemLabelMap.set(`${act.id}::${item.id}`, `Actividad ${act.id}, pregunta ${letra(pCount)}`);
            }
          }
        }
      }
    }
  }

  async function handleDelete() {
    if (!window.confirm('¿Eliminar esta ruta permanentemente?')) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/routes/${route.id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('No se pudo eliminar.');
      router.push('/');
      router.refresh();
    } catch {
      setDeleting(false);
    }
  }

  const metricas = route.metricas as {
    duracion_ms?: number;
    caracteres_salida?: number;
    tokens_estimados_salida?: number;
    figuras_por_etapa?: Record<string, number> | null;
    ejercicios_por_oa?: Record<string, number>;
    uso_api?: { input_tokens?: number; output_tokens?: number; total_tokens?: number } | null;
  } | null;

  return (
    <div>
      <div className="sticky-bar">
        <div className="sticky-bar-inner">
          <div className="row-wrap">
            <Link href="/" className="btn btn-ghost btn-sm">
              <ArrowLeft size={15} />
              <span>Mis Rutas</span>
            </Link>
            <span style={{ color: 'var(--border-strong)' }}>|</span>
            <span className="mono" style={{ fontSize: 12.5, fontWeight: 600 }}>
              {route.id_ruta}
            </span>
            <span className={`badge badge-${route.estado}`}>{route.estado}</span>
            {route.es_demo && <span className="badge badge-demo">Demo v1.7.0</span>}
          </div>

          <div className="row-wrap">
            {contenido && (
              <>
                <a
                  href={`/api/routes/${route.id}/word?tipo=estudiante`}
                  className="btn btn-primary btn-sm"
                >
                  <Download size={14} />
                  <span>Word Estudiante (.docx)</span>
                </a>
                {hasRevision && (
                  <a
                    href={`/api/routes/${route.id}/word?tipo=docente`}
                    className="btn btn-accent btn-sm"
                  >
                    <Download size={14} />
                    <span>Word Docente (.docx)</span>
                  </a>
                )}
                <a
                  href={`/api/routes/${route.id}/json?tipo=paquete`}
                  className="btn btn-secondary btn-sm"
                >
                  <FileJson size={14} />
                  <span>JSON</span>
                </a>
              </>
            )}
            {route.solicitud && (
              <a
                href={`/api/routes/${route.id}/json?tipo=solicitud`}
                className="btn btn-secondary btn-sm"
              >
                <FileJson size={14} />
                <span>Solicitud</span>
              </a>
            )}
            <button
              type="button"
              className="btn btn-danger btn-sm"
              disabled={deleting}
              onClick={handleDelete}
            >
              <Trash2 size={14} />
              <span>Eliminar</span>
            </button>
          </div>
        </div>
      </div>

      {route.error_detalle && (
        <div className="notice notice-error" style={{ marginBottom: 20 }}>
          <AlertCircle size={17} style={{ flexShrink: 0, marginTop: 2 }} />
          <div>
            <strong>Error registrado:</strong> {route.error_detalle}
          </div>
        </div>
      )}

      {!contenido ? (
        <div className="surface surface-pad stack-md">
          <h1 className="doc-title" style={{ marginBottom: 0 }}>
            Ruta {route.id_ruta} · {route.asignatura} ({route.curso})
          </h1>
          <p style={{ color: 'var(--ink-secondary)' }}>
            Esta ruta está en estado <strong>{route.estado}</strong> y aún no tiene contenido generado por IA.
            Puedes descargar la solicitud JSON compilada, revisar tus claves API en{' '}
            <Link href="/configuracion" style={{ color: 'var(--teal)', fontWeight: 600 }}>
              Configuración
            </Link>{' '}
            o volver a{' '}
            <Link href="/nueva" style={{ color: 'var(--teal)', fontWeight: 600 }}>
              Nueva Ruta
            </Link>{' '}
            para generarla.
          </p>
          <div className="table-wrap">
            <table className="doc-ficha">
              <tbody>
                <tr>
                  <th>Asignatura / Curso</th>
                  <td>
                    {route.asignatura} · {route.curso}
                  </td>
                </tr>
                <tr>
                  <th>Objetivos</th>
                  <td>
                    {(route.objetivos_aprendizaje ?? []).map((oa) => (
                      <div key={oa.id} style={{ marginBottom: 8 }}>
                        <strong>{oa.codigo ?? oa.id}</strong>
                        <p style={{ whiteSpace: 'pre-line', marginTop: 2 }}>{oa.texto}</p>
                      </div>
                    ))}
                  </td>
                </tr>
                <tr>
                  <th>Opciones</th>
                  <td>
                    Figuras: {route.incluir_figuras ? 'Activadas' : 'Desactivadas'} · Revisión docente:{' '}
                    {route.incluir_revision_docente ? 'Activada' : 'Desactivada'} · Proveedor:{' '}
                    <span className="mono">{route.proveedor ?? route.generacion?.proveedor ?? 'openai'}</span> · Modelo:{' '}
                    <span className="mono">{route.modelo ?? '—'}</span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <>
          <div className="tabs">
            <button
              type="button"
              className={`tab-btn${tab === 'estudiante' ? ' active' : ''}`}
              onClick={() => setTab('estudiante')}
            >
              <GraduationCap size={16} />
              <span>Guía del Estudiante</span>
            </button>
            {hasRevision && (
              <button
                type="button"
                className={`tab-btn${tab === 'docente' ? ' active' : ''}`}
                onClick={() => setTab('docente')}
              >
                <BookOpen size={16} />
                <span>Revisión Docente</span>
              </button>
            )}
            <button
              type="button"
              className={`tab-btn${tab === 'auditoria' ? ' active' : ''}`}
              onClick={() => setTab('auditoria')}
            >
              <ClipboardCheck size={16} />
              <span>Auditoría y Fuentes</span>
            </button>
          </div>

          {tab === 'estudiante' && (
            <article className="sheet">
              <h1 className="doc-title">{contenido.definiciones.titulo}</h1>
              {route.es_demo && (
                <div className="notice notice-warn" style={{ marginBottom: 20 }}>
                  <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: 2 }} />
                  <span>
                    Ejemplo técnico de demostración (v1.7.0). No generado por la API ni validado para uso directo en aula.
                  </span>
                </div>
              )}

              <table className="doc-ficha">
                <tbody>
                  <tr>
                    <th>Asignatura</th>
                    <td>{route.entrada.asignatura}</td>
                  </tr>
                  <tr>
                    <th>Curso</th>
                    <td>{route.entrada.curso}</td>
                  </tr>
                  <tr>
                    <th>Código de la ruta</th>
                    <td className="mono">{route.entrada.id_ruta}</td>
                  </tr>
                  <tr>
                    <th>Objetivos de aprendizaje</th>
                    <td>
                      {(route.objetivos_aprendizaje ?? []).map((oa) => (
                        <div key={oa.id} style={{ marginBottom: 8 }}>
                          {oa.codigo && <strong>{oa.codigo.replace(/^.*?\bOA\s*/, 'OA ')}</strong>}
                          <p style={{ whiteSpace: 'pre-line', marginTop: 2 }}>{oa.texto}</p>
                        </div>
                      ))}
                    </td>
                  </tr>
                  <tr>
                    <th>Producto</th>
                    <td>{contenido.definiciones.producto}</td>
                  </tr>
                  <tr>
                    <th>Duración</th>
                    <td>
                      {contenido.definiciones.horas_pedagogicas} horas pedagógicas de 45 minutos (
                      {contenido.definiciones.horas_pedagogicas * 45} min)
                    </td>
                  </tr>
                  <tr>
                    <th>Materiales</th>
                    <td>
                      <ul style={{ margin: 0, paddingLeft: 18 }}>
                        {contenido.materiales.map((m, i) => (
                          <li key={i}>{m}</li>
                        ))}
                      </ul>
                    </td>
                  </tr>
                </tbody>
              </table>

              {ETAPAS.map(([key, label], idx) => {
                const etapa = contenido[key];
                return (
                  <section key={key} className="doc-stage">
                    <div className="doc-stage-head">
                      <h2 className="doc-stage-title">
                        Etapa {idx + 1} · {label}
                      </h2>
                      <span className="doc-stage-time">{etapa.tiempo_minutos} min</span>
                    </div>
                    <p className="doc-p">{etapa.introduccion}</p>

                    {etapa.actividades.map((act) => (
                      <div key={act.id} className="doc-activity">
                        <h3 className="doc-activity-title">
                          Actividad {act.id}
                          {act.titulo ? ` · ${act.titulo}` : ''}
                        </h3>
                        <ActivityBlocks bloques={act.contenido} />
                      </div>
                    ))}

                    <div className="doc-pause">
                      <div className="doc-pause-title">Revisa tu trabajo con tu docente</div>
                      {etapa.cierre.map((c, cIdx) => (
                        <ContentBlock key={cIdx} block={c} />
                      ))}
                    </div>
                  </section>
                );
              })}

              <section className="doc-stage">
                <div className="doc-stage-head">
                  <h2 className="doc-stage-title">Rúbrica del producto</h2>
                </div>
                {contenido.rubrica.map((criterio, i) => (
                  <div key={i} style={{ marginTop: 18 }}>
                    <h3 className="doc-activity-title">{criterio.criterio}</h3>
                    <table className="doc-table">
                      <thead>
                        <tr>
                          <th style={{ width: '24%' }}>Nivel</th>
                          <th>Desempeño</th>
                        </tr>
                      </thead>
                      <tbody>
                        <tr>
                          <td><strong>1 · Por lograr</strong></td>
                          <td>{criterio.por_lograr}</td>
                        </tr>
                        <tr>
                          <td><strong>2 · Inicial</strong></td>
                          <td>{criterio.inicial}</td>
                        </tr>
                        <tr>
                          <td><strong>3 · Logrado</strong></td>
                          <td>{criterio.logrado}</td>
                        </tr>
                        <tr>
                          <td><strong>4 · Excelencia</strong></td>
                          <td>{criterio.excelencia}</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                ))}
              </section>

              {contenido.anexos.map((anexo, idx) => (
                <section key={idx} className="doc-stage">
                  <h2 className="doc-stage-title" style={{ marginBottom: 12 }}>
                    {anexo.titulo}
                  </h2>
                  {anexo.contenido.map((b, bIdx) => (
                    <ContentBlock key={bIdx} block={b} />
                  ))}
                </section>
              ))}
            </article>
          )}

          {tab === 'docente' && contenido.revision_docente && (
            <article className="sheet stack-lg">
              <div>
                <h1 className="doc-title">Revisión docente de la ruta de aprendizaje</h1>
                <p style={{ color: 'var(--ink-secondary)', fontSize: 14 }}>
                  Este documento contiene soluciones y orientaciones de revisión. La matriz de cobertura es una propuesta que requiere juicio docente; no certifica por sí sola la cobertura ni la exactitud del contenido.
                </p>
              </div>

              <section>
                <h2 className="doc-stage-title" style={{ marginBottom: 12 }}>
                  Definiciones y procedencia
                </h2>
                <table className="doc-table">
                  <thead>
                    <tr>
                      <th>Campo</th>
                      <th>Valor</th>
                      <th>Origen</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(['titulo', 'producto', 'horas_pedagogicas'] as const).map((campo) => {
                      const orig = route.origen_definiciones?.[campo] ?? 'propuesto_por_modelo';
                      return (
                        <tr key={campo}>
                          <td style={{ fontWeight: 600 }}>
                            {campo === 'titulo'
                              ? 'Título'
                              : campo === 'producto'
                                ? 'Producto'
                                : 'Horas pedagógicas'}
                          </td>
                          <td>{String(contenido.definiciones[campo])}</td>
                          <td>
                            <span className={`badge ${orig === 'aportado' ? 'badge-completado' : 'badge-preparado'}`}>
                              {orig === 'aportado' ? 'Aportado en la tabla' : 'Propuesto por el modelo'}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </section>

              <section>
                <h2 className="doc-stage-title" style={{ marginBottom: 12 }}>
                  Alertas para revisar
                </h2>
                {contenido.revision_docente.alertas.length === 0 ? (
                  <p className="doc-p">
                    No se declararon alertas. Esto no sustituye la revisión pedagógica.
                  </p>
                ) : (
                  <div className="stack-sm">
                    {contenido.revision_docente.alertas.map((alerta, i) => (
                      <div key={i} className="notice notice-warn">
                        <AlertTriangle size={15} style={{ flexShrink: 0, marginTop: 2 }} />
                        <span>{alerta}</span>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <section>
                <h2 className="doc-stage-title" style={{ marginBottom: 12 }}>
                  Cobertura de los objetivos de aprendizaje
                </h2>
                <div className="stack-md">
                  {contenido.revision_docente.cobertura_oa.map((cob, i) => (
                    <div key={i} className="doc-item">
                      <div className="row-wrap" style={{ marginBottom: 6 }}>
                        <span className="mono" style={{ fontWeight: 700, color: 'var(--teal)' }}>
                          {oaLabelMap.get(cob.oa_id) ?? cob.oa_id}
                        </span>
                        <span style={{ fontSize: 12.5, color: 'var(--ink-muted)' }}>
                          Actividades: {cob.actividades.join(', ')}
                        </span>
                      </div>
                      <h3 style={{ fontFamily: 'var(--font-serif)', fontSize: 17, marginBottom: 6 }}>
                        {cob.componente_oa}
                      </h3>
                      <p className="doc-p" style={{ marginBottom: 0 }}>
                        {cob.evidencia}
                      </p>
                    </div>
                  ))}
                </div>
              </section>

              <section>
                <h2 className="doc-stage-title" style={{ marginBottom: 12 }}>
                  Solucionario y retroalimentación
                </h2>
                <div className="stack-md">
                  {contenido.revision_docente.solucionario.map((sol, i) => (
                    <div key={i} className="doc-item">
                      <div className="doc-item-letter">
                        {itemLabelMap.get(`${sol.actividad_id}::${sol.item_id ?? 'NONE'}`) ??
                          `Actividad ${sol.actividad_id}`}
                      </div>
                      <p className="doc-p">{sol.orientacion}</p>
                      {sol.desarrollo.map((b, bIdx) => (
                        <ContentBlock key={bIdx} block={b} />
                      ))}
                    </div>
                  ))}
                </div>
              </section>
            </article>
          )}

          {tab === 'auditoria' && (
            <div className="stack-lg">
              <div className="summary-grid">
                <div className="summary-item">
                  <div className="summary-label">Versión motor</div>
                  <div className="summary-value mono" style={{ fontSize: 20 }}>
                    v{route.version}
                  </div>
                </div>
                <div className="summary-item">
                  <div className="summary-label">Tiempo total</div>
                  <div className="summary-value" style={{ fontSize: 22 }}>
                    {route.minutos_totales ?? '—'} min
                  </div>
                </div>
                <div className="summary-item">
                  <div className="summary-label">Proveedor / Modelo</div>
                  <div className="summary-value mono" style={{ fontSize: 14 }}>
                    {route.proveedor || route.generacion?.proveedor
                      ? `${route.proveedor ?? route.generacion?.proveedor} / `
                      : ''}
                    {route.modelo ?? '—'}
                  </div>
                </div>
                <div className="summary-item">
                  <div className="summary-label">Tokens API</div>
                  <div className="summary-value mono" style={{ fontSize: 18 }}>
                    {metricas?.uso_api?.total_tokens?.toLocaleString('es-CL') ?? '—'}
                  </div>
                </div>
              </div>

              {(route.validacion_avisos ?? []).length > 0 && (
                <div className="surface surface-pad stack-sm">
                  <h2 style={{ fontFamily: 'var(--font-serif)', fontSize: 20 }}>Avisos de validación</h2>
                  {route.validacion_avisos.map((av, i) => (
                    <div key={i} className="notice notice-warn">
                      <AlertTriangle size={15} style={{ flexShrink: 0, marginTop: 2 }} />
                      <span>{av}</span>
                    </div>
                  ))}
                </div>
              )}

              <div className="form-grid">
                <div className="surface surface-pad stack-sm">
                  <h2 style={{ fontFamily: 'var(--font-serif)', fontSize: 20 }}>
                    Ejercicios de Etapa 3 por OA
                  </h2>
                  {metricas?.ejercicios_por_oa ? (
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>OA</th>
                          <th>Cantidad en Etapa 3</th>
                        </tr>
                      </thead>
                      <tbody>
                        {Object.entries(metricas.ejercicios_por_oa).map(([k, v]) => (
                          <tr key={k}>
                            <td className="mono">{oaLabelMap.get(k) ?? k}</td>
                            <td>{v}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  ) : (
                    <p style={{ color: 'var(--ink-secondary)', fontSize: 14 }}>Sin métricas registradas.</p>
                  )}
                </div>

                <div className="surface surface-pad stack-sm">
                  <h2 style={{ fontFamily: 'var(--font-serif)', fontSize: 20 }}>
                    Apoyos visuales por etapa
                  </h2>
                  {metricas?.figuras_por_etapa ? (
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>Etapa</th>
                          <th>Figuras</th>
                        </tr>
                      </thead>
                      <tbody>
                        {Object.entries(metricas.figuras_por_etapa).map(([k, v]) => (
                          <tr key={k}>
                            <td className="mono">{k}</td>
                            <td>{v}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  ) : (
                    <p style={{ color: 'var(--ink-secondary)', fontSize: 14 }}>
                      {route.incluir_figuras ? 'Sin conteo registrado.' : 'Figuras deshabilitadas para esta ruta.'}
                    </p>
                  )}
                </div>
              </div>

              <div className="surface surface-pad stack-md">
                <h2 style={{ fontFamily: 'var(--font-serif)', fontSize: 20 }}>
                  Trazabilidad de fuentes curriculares MINEDUC
                </h2>
                {(route.fuentes_curriculares ?? []).length === 0 ? (
                  <p style={{ color: 'var(--ink-secondary)', fontSize: 14 }}>
                    Esta ruta no tiene páginas PDF asociadas (ruta demo o JSON importado sin metadatos de fuentes).
                  </p>
                ) : (
                  <div className="stack-sm">
                    {(route.fuentes_curriculares ?? []).map((f) => (
                      <div
                        key={f.id}
                        style={{
                          padding: 14,
                          border: '1px solid var(--border)',
                          borderRadius: 'var(--radius-sm)',
                          background: 'var(--bg-paper)',
                        }}
                      >
                        <div style={{ fontWeight: 600 }}>{f.titulo}</div>
                        <div style={{ fontSize: 13, color: 'var(--ink-secondary)', marginTop: 2 }}>
                          {f.edicion}
                          {f.paginas?.length > 0
                            ? ` · Páginas PDF utilizadas: ${f.paginas.join(', ')}`
                            : ' · Basado en OA oficiales e Indicadores de Evaluación MINEDUC'}
                        </div>
                        {f.sha256_pdf && (
                          <div className="mono" style={{ fontSize: 11.5, color: 'var(--ink-muted)', marginTop: 4, wordBreak: 'break-all' }}>
                            SHA-256 PDF: {f.sha256_pdf}
                          </div>
                        )}
                        <div className="mono" style={{ fontSize: 11.5, color: 'var(--ink-muted)', wordBreak: 'break-all', marginTop: f.sha256_pdf ? 0 : 4 }}>
                          SHA-256 extracto: {f.sha256_texto}
                        </div>
                        <a
                          href={f.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          style={{ display: 'inline-flex', alignItems: 'center', gap: 5, marginTop: 6, fontSize: 12.5, color: 'var(--teal)', fontWeight: 600 }}
                        >
                          <span>Abrir PDF oficial</span>
                          <ExternalLink size={12} />
                        </a>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
