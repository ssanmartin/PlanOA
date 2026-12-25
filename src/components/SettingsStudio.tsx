'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  PlugZap,
  Save,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import type { AIProviderId, AIProviderInfo } from '@/lib/ai/catalog';
import type { UserAISettingsSummary } from '@/lib/ai/settings';

interface SettingsStudioProps {
  initialSettings: UserAISettingsSummary;
  providersCatalog: AIProviderInfo[];
}

interface DetectedState {
  loading: boolean;
  error: string | null;
  totalModels?: number;
  models?: Array<{ id: string; label?: string }>;
}

interface KeyFeedback {
  type: 'success' | 'error';
  message: string;
}

export default function SettingsStudio({
  initialSettings,
  providersCatalog,
}: SettingsStudioProps) {
  const router = useRouter();
  const [settings, setSettings] = useState<UserAISettingsSummary>(initialSettings);

  const [defaultProvider, setDefaultProvider] = useState<AIProviderId>(
    initialSettings.defaultProvider
  );
  const initialProviderInfo =
    providersCatalog.find((p) => p.id === initialSettings.defaultProvider) ?? providersCatalog[0];
  const initialIsCatalogModel = initialProviderInfo.models.some(
    (m) => m.id === initialSettings.defaultModel
  );
  const [defaultModelSelect, setDefaultModelSelect] = useState<string>(
    initialIsCatalogModel ? initialSettings.defaultModel : initialProviderInfo.defaultModel
  );
  const [defaultCustomModel, setDefaultCustomModel] = useState<string>(
    initialIsCatalogModel ? '' : initialSettings.defaultModel
  );
  const [savingDefault, setSavingDefault] = useState(false);
  const [defaultFeedback, setDefaultFeedback] = useState<KeyFeedback | null>(null);

  const [keyInputs, setKeyInputs] = useState<Record<AIProviderId, string>>({
    openai: '',
    anthropic: '',
    google: '',
  });
  const [showKey, setShowKey] = useState<Record<AIProviderId, boolean>>({
    openai: false,
    anthropic: false,
    google: false,
  });
  const [savingKey, setSavingKey] = useState<Record<AIProviderId, boolean>>({
    openai: false,
    anthropic: false,
    google: false,
  });
  const [deletingKey, setDeletingKey] = useState<Record<AIProviderId, boolean>>({
    openai: false,
    anthropic: false,
    google: false,
  });
  const [keyFeedback, setKeyFeedback] = useState<Partial<Record<AIProviderId, KeyFeedback>>>({});
  const [detected, setDetected] = useState<Partial<Record<AIProviderId, DetectedState>>>({});

  const activeProviderInfo =
    providersCatalog.find((p) => p.id === defaultProvider) ?? providersCatalog[0];
  const effectiveDefaultModel = defaultCustomModel.trim() || defaultModelSelect;
  const activeModelMeta = activeProviderInfo.models.find((m) => m.id === defaultModelSelect);

  function handleSelectDefaultProvider(providerId: AIProviderId) {
    setDefaultProvider(providerId);
    const info = providersCatalog.find((p) => p.id === providerId);
    if (info) {
      if (settings.defaultProvider === providerId) {
        const isCat = info.models.some((m) => m.id === settings.defaultModel);
        setDefaultModelSelect(isCat ? settings.defaultModel : info.defaultModel);
        setDefaultCustomModel(isCat ? '' : settings.defaultModel);
      } else {
        setDefaultModelSelect(info.defaultModel);
        setDefaultCustomModel('');
      }
    }
    setDefaultFeedback(null);
  }

  async function handleSaveDefaults() {
    setSavingDefault(true);
    setDefaultFeedback(null);
    try {
      const res = await fetch('/api/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          defaultProvider,
          defaultModel: effectiveDefaultModel,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'No se pudo guardar la preferencia.');
      setSettings(data.settings as UserAISettingsSummary);
      setDefaultFeedback({
        type: 'success',
        message: `Preferencia guardada: ${activeProviderInfo.name} · ${effectiveDefaultModel}.`,
      });
      router.refresh();
    } catch (err) {
      setDefaultFeedback({
        type: 'error',
        message: (err as Error).message,
      });
    } finally {
      setSavingDefault(false);
    }
  }

  async function handleSaveKey(providerId: AIProviderId) {
    const raw = keyInputs[providerId].trim();
    if (!raw) {
      setKeyFeedback((prev) => ({
        ...prev,
        [providerId]: { type: 'error', message: 'Pega una clave API válida antes de guardar.' },
      }));
      return;
    }

    setSavingKey((prev) => ({ ...prev, [providerId]: true }));
    setKeyFeedback((prev) => ({ ...prev, [providerId]: undefined }));
    try {
      const res = await fetch('/api/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          keys: { [providerId]: raw },
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'No se pudo guardar la clave.');
      setSettings(data.settings as UserAISettingsSummary);
      setKeyInputs((prev) => ({ ...prev, [providerId]: '' }));
      setShowKey((prev) => ({ ...prev, [providerId]: false }));
      setKeyFeedback((prev) => ({
        ...prev,
        [providerId]: {
          type: 'success',
          message: 'Clave cifrada y guardada en Supabase Vault.',
        },
      }));
      router.refresh();
    } catch (err) {
      setKeyFeedback((prev) => ({
        ...prev,
        [providerId]: { type: 'error', message: (err as Error).message },
      }));
    } finally {
      setSavingKey((prev) => ({ ...prev, [providerId]: false }));
    }
  }

  async function handleDeleteKey(providerId: AIProviderId, providerName: string) {
    if (!window.confirm(`¿Eliminar tu clave personal de ${providerName} de Supabase Vault?`)) {
      return;
    }
    setDeletingKey((prev) => ({ ...prev, [providerId]: true }));
    setKeyFeedback((prev) => ({ ...prev, [providerId]: undefined }));
    try {
      const res = await fetch('/api/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          keys: { [providerId]: null },
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'No se pudo eliminar la clave.');
      setSettings(data.settings as UserAISettingsSummary);
      setDetected((prev) => ({ ...prev, [providerId]: undefined }));
      setKeyFeedback((prev) => ({
        ...prev,
        [providerId]: { type: 'success', message: 'Clave personal eliminada.' },
      }));
      router.refresh();
    } catch (err) {
      setKeyFeedback((prev) => ({
        ...prev,
        [providerId]: { type: 'error', message: (err as Error).message },
      }));
    } finally {
      setDeletingKey((prev) => ({ ...prev, [providerId]: false }));
    }
  }

  async function handleTestProvider(providerId: AIProviderId) {
    setDetected((prev) => ({
      ...prev,
      [providerId]: { loading: true, error: null },
    }));
    try {
      const pendingKey = keyInputs[providerId].trim();
      const res = await fetch('/api/settings/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: providerId,
          apiKey: pendingKey || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error al probar la conexión.');
      setDetected((prev) => ({
        ...prev,
        [providerId]: {
          loading: false,
          error: null,
          totalModels: Number(data.totalModels ?? 0),
          models: Array.isArray(data.models) ? data.models : [],
        },
      }));
    } catch (err) {
      setDetected((prev) => ({
        ...prev,
        [providerId]: {
          loading: false,
          error: (err as Error).message,
        },
      }));
    }
  }

  function handlePickDetectedModel(providerId: AIProviderId, modelId: string) {
    const info = providersCatalog.find((p) => p.id === providerId);
    setDefaultProvider(providerId);
    if (info && info.models.some((m) => m.id === modelId)) {
      setDefaultModelSelect(modelId);
      setDefaultCustomModel('');
    } else {
      setDefaultModelSelect(info?.defaultModel ?? modelId);
      setDefaultCustomModel(modelId);
    }
    setDefaultFeedback({
      type: 'success',
      message: `Modelo seleccionado: ${modelId}. Haz clic en «Guardar preferencia predeterminada» para fijarlo.`,
    });
  }

  function renderStatusBadge(providerId: AIProviderId) {
    const st = settings.providers[providerId];
    if (st.source === 'user') {
      return <span className="badge badge-completado">Clave personal</span>;
    }
    if (st.source === 'server') {
      return <span className="badge badge-preparado">Clave servidor</span>;
    }
    return <span className="badge badge-error">Sin clave</span>;
  }

  return (
    <div className="stack-lg">
      <div className="page-header">
        <div>
          <h1 className="page-title">Configuración de IA y Claves API</h1>
          <p className="page-subtitle">
            Elige tu proveedor y modelo estado del arte predeterminado entre OpenAI, Anthropic (Claude) y Google (Gemini), y guarda tus claves secretas cifradas por usuario.
          </p>
        </div>
      </div>

      <section className="surface surface-pad stack-lg">
        <div>
          <h2 style={{ fontFamily: 'var(--font-serif)', fontSize: 22 }}>
            Proveedor y modelo predeterminados
          </h2>
          <p style={{ fontSize: 13.5, color: 'var(--ink-secondary)', marginTop: 4 }}>
            Esta selección se aplica por defecto en <strong>Nueva Ruta</strong> y en la carga masiva CSV/XLSX (también puedes cambiarla por ruta).
          </p>
        </div>

        <div className="provider-grid">
          {providersCatalog.map((prov) => {
            const isSelected = defaultProvider === prov.id;
            return (
              <button
                key={prov.id}
                type="button"
                className={`provider-card${isSelected ? ' selected' : ''}`}
                onClick={() => handleSelectDefaultProvider(prov.id)}
              >
                <div className="provider-card-header">
                  <span className="provider-card-title">{prov.name}</span>
                  {renderStatusBadge(prov.id)}
                </div>
                <div style={{ fontSize: 12.5, color: 'var(--ink-secondary)' }}>
                  {prov.apiLabel} · Por defecto: <code className="mono">{prov.defaultModel}</code>
                </div>
                <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                  {prov.models.length} modelos SOTA disponibles en el catálogo
                </div>
              </button>
            );
          })}
        </div>

        <div className="form-grid">
          <div>
            <label className="field-label" htmlFor="cfg-default-model">
              Modelo de {activeProviderInfo.name}
            </label>
            <select
              id="cfg-default-model"
              className="select"
              value={defaultModelSelect}
              onChange={(e) => {
                setDefaultModelSelect(e.target.value);
                setDefaultCustomModel('');
              }}
            >
              {activeProviderInfo.models.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label} — {m.tier} ({m.contextWindow})
                </option>
              ))}
            </select>
            {activeModelMeta && !defaultCustomModel.trim() && (
              <p className="field-hint" style={{ marginTop: 6 }}>
                <code className="mono">{activeModelMeta.id}</code> · {activeModelMeta.description}
              </p>
            )}
          </div>

          <div>
            <label className="field-label" htmlFor="cfg-custom-model">
              O escribe un ID de modelo personalizado
            </label>
            <input
              id="cfg-custom-model"
              type="text"
              className="input mono"
              placeholder={`Por defecto: ${defaultModelSelect}`}
              value={defaultCustomModel}
              onChange={(e) => setDefaultCustomModel(e.target.value)}
            />
            <p className="field-hint" style={{ marginTop: 6 }}>
              Útil si deseas usar un snapshot específico detectado con «Probar y detectar modelos».
            </p>
          </div>
        </div>

        {defaultFeedback && (
          <div className={`notice ${defaultFeedback.type === 'success' ? 'notice-success' : 'notice-error'}`}>
            {defaultFeedback.type === 'success' ? (
              <CheckCircle2 size={16} style={{ flexShrink: 0, marginTop: 2 }} />
            ) : (
              <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 2 }} />
            )}
            <span>{defaultFeedback.message}</span>
          </div>
        )}

        <div className="row-wrap" style={{ justifyContent: 'flex-end', borderTop: '1px solid var(--border)', paddingTop: 14 }}>
          <button
            type="button"
            className="btn btn-primary"
            disabled={savingDefault}
            onClick={handleSaveDefaults}
          >
            {savingDefault ? <Loader2 size={15} className="spin" /> : <Save size={15} />}
            <span>Guardar preferencia predeterminada</span>
          </button>
        </div>
      </section>

      <section className="surface surface-pad stack-lg">
        <div>
          <h2 style={{ fontFamily: 'var(--font-serif)', fontSize: 22 }}>
            Claves API secretas
          </h2>
          <p style={{ fontSize: 13.5, color: 'var(--ink-secondary)', marginTop: 4 }}>
            Ingresa tus propias claves de OpenAI, Anthropic o Google AI Studio. Si no guardas una clave personal y existe una variable de entorno en el servidor, se usa esa como respaldo.
          </p>
        </div>

        <div className="notice notice-info">
          <ShieldCheck size={17} style={{ flexShrink: 0, marginTop: 2 }} />
          <span>
            <strong>Almacenamiento cifrado en Supabase Vault:</strong> tus claves se cifran con AEAD en reposo, quedan aisladas estrictamente a tu cuenta mediante RLS y <strong>nunca se devuelven en texto plano</strong> al navegador ni se guardan en las solicitudes o exportaciones JSON.
          </span>
        </div>

        <div className="stack-md">
          {providersCatalog.map((prov) => {
            const st = settings.providers[prov.id];
            const fb = keyFeedback[prov.id];
            const det = detected[prov.id];
            const isSaving = savingKey[prov.id];
            const isDeleting = deletingKey[prov.id];

            return (
              <div key={prov.id} className="provider-key-card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                  <div className="row-wrap">
                    <KeyRound size={17} color="var(--teal)" />
                    <strong style={{ fontFamily: 'var(--font-serif)', fontSize: 18 }}>
                      {prov.name}
                    </strong>
                    {renderStatusBadge(prov.id)}
                  </div>
                  <a
                    href={prov.keyUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12.5, color: 'var(--teal)', fontWeight: 600 }}
                  >
                    <span>Obtener clave en {prov.vendor}</span>
                    <ExternalLink size={12} />
                  </a>
                </div>

                <div style={{ fontSize: 13, color: 'var(--ink-secondary)' }}>
                  {st.hasUserKey ? (
                    <>
                      Clave personal guardada: <code className="mono">{st.keyHint}</code>
                      {st.updatedAt && (
                        <span style={{ color: 'var(--ink-muted)' }}>
                          {' '}· Actualizada el {new Date(st.updatedAt).toLocaleDateString('es-CL')}
                        </span>
                      )}
                    </>
                  ) : st.hasServerKey ? (
                    <>
                      Usando variable de entorno del servidor (<code className="mono">{prov.envVarNames[0]}</code>). Puedes agregar tu clave personal para sobrescribirla.
                    </>
                  ) : (
                    <>
                      Sin clave configurada. Variable de servidor opcional: <code className="mono">{prov.envVarNames[0]}</code>.
                    </>
                  )}
                </div>

                <div className="form-grid" style={{ alignItems: 'end' }}>
                  <div>
                    <label className="field-label" htmlFor={`key-${prov.id}`}>
                      {st.hasUserKey ? 'Reemplazar clave API secreta' : 'Nueva clave API secreta'}
                    </label>
                    <div className="secret-input-wrap">
                      <input
                        id={`key-${prov.id}`}
                        type={showKey[prov.id] ? 'text' : 'password'}
                        autoComplete="off"
                        spellCheck={false}
                        className="input mono"
                        placeholder={prov.keyPlaceholder}
                        value={keyInputs[prov.id]}
                        onChange={(e) =>
                          setKeyInputs((prev) => ({ ...prev, [prov.id]: e.target.value }))
                        }
                      />
                      <button
                        type="button"
                        className="secret-toggle-btn"
                        aria-label={showKey[prov.id] ? 'Ocultar clave' : 'Mostrar clave'}
                        onClick={() =>
                          setShowKey((prev) => ({ ...prev, [prov.id]: !prev[prov.id] }))
                        }
                      >
                        {showKey[prov.id] ? <EyeOff size={15} /> : <Eye size={15} />}
                      </button>
                    </div>
                  </div>

                  <div className="row-wrap">
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      disabled={isSaving || !keyInputs[prov.id].trim()}
                      onClick={() => handleSaveKey(prov.id)}
                    >
                      {isSaving ? <Loader2 size={14} className="spin" /> : <Save size={14} />}
                      <span>Guardar clave</span>
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      disabled={Boolean(det?.loading) || (!keyInputs[prov.id].trim() && !st.configured)}
                      onClick={() => handleTestProvider(prov.id)}
                    >
                      {det?.loading ? <Loader2 size={14} className="spin" /> : <PlugZap size={14} />}
                      <span>Probar y detectar modelos</span>
                    </button>
                    {st.hasUserKey && (
                      <button
                        type="button"
                        className="btn btn-danger btn-sm"
                        disabled={isDeleting}
                        onClick={() => handleDeleteKey(prov.id, prov.name)}
                      >
                        {isDeleting ? <Loader2 size={14} className="spin" /> : <Trash2 size={14} />}
                        <span>Eliminar</span>
                      </button>
                    )}
                  </div>
                </div>

                {fb && (
                  <div className={`notice ${fb.type === 'success' ? 'notice-success' : 'notice-error'}`} style={{ padding: '8px 12px', fontSize: 13 }}>
                    {fb.type === 'success' ? (
                      <CheckCircle2 size={15} style={{ flexShrink: 0, marginTop: 1 }} />
                    ) : (
                      <AlertCircle size={15} style={{ flexShrink: 0, marginTop: 1 }} />
                    )}
                    <span>{fb.message}</span>
                  </div>
                )}

                {det && !det.loading && det.error && (
                  <div className="notice notice-error" style={{ padding: '8px 12px', fontSize: 13 }}>
                    <AlertCircle size={15} style={{ flexShrink: 0, marginTop: 1 }} />
                    <span>{det.error}</span>
                  </div>
                )}

                {det && !det.loading && !det.error && det.models && (
                  <div className="detected-models-box">
                    <div style={{ fontSize: 12.5, color: 'var(--forest)', fontWeight: 600 }}>
                      Conexión exitosa · {det.totalModels} modelo{det.totalModels === 1 ? '' : 's'} de texto detectado{det.totalModels === 1 ? '' : 's'} (haz clic en uno para seleccionarlo):
                    </div>
                    {det.models.length === 0 ? (
                      <div style={{ fontSize: 12.5, color: 'var(--ink-muted)' }}>
                        La clave respondió correctamente pero no retornó modelos filtrables.
                      </div>
                    ) : (
                      <div className="detected-models-list">
                        {det.models.map((m) => (
                          <button
                            key={m.id}
                            type="button"
                            className={`model-chip${
                              defaultProvider === prov.id && effectiveDefaultModel === m.id
                                ? ' active'
                                : ''
                            }`}
                            title={m.label || m.id}
                            onClick={() => handlePickDetectedModel(prov.id, m.id)}
                          >
                            {m.id}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
