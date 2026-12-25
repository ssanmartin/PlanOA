'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';
import { AlertCircle, Loader2, LogIn } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = searchParams.get('next');
  const safeNext = nextPath && nextPath.startsWith('/') && !nextPath.startsWith('//') ? nextPath : '/';
  const queryError = searchParams.get('error');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(
    queryError === 'confirmacion_invalida'
      ? 'El enlace de confirmación no es válido o expiró.'
      : null
  );

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const supabase = createClient();
      const { error: authError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (authError) {
        setError(
          authError.message === 'Invalid login credentials'
            ? 'Correo o contraseña incorrectos.'
            : authError.message === 'Email not confirmed'
              ? 'Debes confirmar tu correo electrónico antes de iniciar sesión.'
              : authError.message
        );
        return;
      }
      router.push(safeNext);
      router.refresh();
    } catch (err) {
      setError((err as Error).message || 'No se pudo iniciar sesión.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="stack-md">
      {error && (
        <div className="notice notice-error" role="alert">
          <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 2 }} />
          <span>{error}</span>
        </div>
      )}

      <div>
        <label className="field-label" htmlFor="login-email">
          Correo electrónico
        </label>
        <input
          id="login-email"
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
        <label className="field-label" htmlFor="login-password">
          Contraseña
        </label>
        <input
          id="login-password"
          type="password"
          className="input"
          required
          autoComplete="current-password"
          placeholder="••••••••"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </div>

      <button type="submit" className="btn btn-primary" disabled={loading} style={{ width: '100%', padding: '11px 16px' }}>
        {loading ? <Loader2 size={16} className="spin" /> : <LogIn size={16} />}
        <span>{loading ? 'Ingresando…' : 'Iniciar sesión'}</span>
      </button>
    </form>
  );
}

export default function LoginPage() {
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
          Ingresa a tu cuenta
        </h1>
        <p style={{ color: 'var(--ink-secondary)', fontSize: 14, marginBottom: 22 }}>
          Cada docente gestiona sus propias rutas, validaciones curriculares y exportaciones Word.
        </p>

        <Suspense fallback={<div style={{ padding: 12, color: 'var(--ink-muted)' }}>Cargando formulario…</div>}>
          <LoginForm />
        </Suspense>

        <p style={{ marginTop: 22, textAlign: 'center', fontSize: 13.5, color: 'var(--ink-secondary)' }}>
          ¿Aún no tienes cuenta?{' '}
          <Link href="/registro" style={{ color: 'var(--teal)', fontWeight: 600 }}>
            Crear cuenta docente
          </Link>
        </p>
      </div>
    </div>
  );
}
