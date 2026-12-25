'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { AlertCircle, CheckCircle2, Loader2, UserPlus } from 'lucide-react';

export default function RegistroPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [password2, setPassword2] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmedMsg, setConfirmedMsg] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setConfirmedMsg(null);
    if (password.length < 6) {
      setError('La contraseña debe tener al menos 6 caracteres.');
      return;
    }
    if (password !== password2) {
      setError('Las contraseñas no coinciden.');
      return;
    }
    setLoading(true);
    try {
      const res = await fetch('/api/auth/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), password }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string; hasSession?: boolean };
      if (!res.ok) {
        setError(data.error || 'No se pudo crear la cuenta.');
        return;
      }
      if (data.hasSession) {
        router.push('/');
        router.refresh();
        return;
      }
      setConfirmedMsg(
        'Cuenta creada. Revisa tu correo electrónico para confirmar tu dirección antes de iniciar sesión.'
      );
    } catch (err) {
      setError((err as Error).message || 'No se pudo crear la cuenta.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="auth-page">
      <div className="auth-card">
        <div className="auth-brand">
          <div className="brand-mark" style={{ width: 42, height: 42, fontSize: 21 }}>
            OA
          </div>
          <div className="brand-text">
            <span className="brand-name" style={{ fontSize: 23 }}>PlanOA</span>
            <span className="brand-sub" style={{ display: 'block' }}>Rutas de Aprendizaje MINEDUC</span>
          </div>
        </div>

        <h1 style={{ fontFamily: 'var(--font-serif)', fontSize: 24, marginBottom: 6 }}>
          Crear cuenta docente
        </h1>
        <p style={{ color: 'var(--ink-secondary)', fontSize: 14, marginBottom: 22 }}>
          Tus rutas y lotes quedan protegidos por usuario mediante Supabase Auth y Row Level Security.
        </p>

        <form onSubmit={handleSubmit} className="stack-md">
          {error && (
            <div className="notice notice-error" role="alert">
              <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 2 }} />
              <span>{error}</span>
            </div>
          )}

          {confirmedMsg && (
            <div className="notice notice-success">
              <CheckCircle2 size={16} style={{ flexShrink: 0, marginTop: 2 }} />
              <span>{confirmedMsg}</span>
            </div>
          )}

          <div>
            <label className="field-label" htmlFor="reg-email">
              Correo electrónico
            </label>
            <input
              id="reg-email"
              type="email"
              className="input"
              required
              autoComplete="email"
              placeholder="docente@escuela.cl"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>

          <div>
            <label className="field-label" htmlFor="reg-password">
              Contraseña
            </label>
            <input
              id="reg-password"
              type="password"
              className="input"
              required
              minLength={6}
              autoComplete="new-password"
              placeholder="Mínimo 6 caracteres"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>

          <div>
            <label className="field-label" htmlFor="reg-password2">
              Confirmar contraseña
            </label>
            <input
              id="reg-password2"
              type="password"
              className="input"
              required
              minLength={6}
              autoComplete="new-password"
              placeholder="Repite la contraseña"
              value={password2}
              onChange={(e) => setPassword2(e.target.value)}
            />
          </div>

          <button type="submit" className="btn btn-primary" disabled={loading} style={{ width: '100%', padding: '11px 16px' }}>
            {loading ? <Loader2 size={16} className="spin" /> : <UserPlus size={16} />}
            <span>{loading ? 'Creando cuenta…' : 'Registrarse'}</span>
          </button>
        </form>

        <p style={{ marginTop: 22, textAlign: 'center', fontSize: 13.5, color: 'var(--ink-secondary)' }}>
          ¿Ya tienes cuenta?{' '}
          <Link href="/login" style={{ color: 'var(--teal)', fontWeight: 600 }}>
            Iniciar sesión
          </Link>
        </p>
      </div>
    </div>
  );
}
