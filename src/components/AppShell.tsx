'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { BookOpen, FilePlus2, FolderKanban, LogOut, Settings } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { AIProviderId } from '@/lib/ai/catalog';

interface AppShellProps {
  userEmail: string;
  children: React.ReactNode;
}

const PROVIDER_SHORT_LABEL: Record<AIProviderId, string> = {
  openai: 'OpenAI',
  anthropic: 'Claude',
  google: 'Gemini',
};

export default function AppShell({ userEmail, children }: AppShellProps) {
  const pathname = usePathname();
  const [aiStatus, setAiStatus] = useState<{
    ready: boolean;
    provider: AIProviderId;
    model: string;
  } | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/status')
      .then((res) => res.json())
      .then((data) => {
        if (!active || !data) return;
        const prov: AIProviderId =
          data.defaultProvider === 'anthropic' || data.defaultProvider === 'google'
            ? data.defaultProvider
            : 'openai';
        const configuredMap = data.configuredProviders as Partial<Record<AIProviderId, boolean>> | undefined;
        const activeReady = Boolean(configuredMap?.[prov] ?? data.aiConfigured ?? data.openaiConfigured);
        setAiStatus({
          ready: activeReady,
          provider: prov,
          model: String(data.defaultModel ?? ''),
        });
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [pathname]);

  const navItems = [
    { href: '/', label: 'Mis Rutas', icon: FolderKanban, active: pathname === '/' || pathname.startsWith('/rutas/') },
    { href: '/nueva', label: 'Nueva Ruta', icon: FilePlus2, active: pathname === '/nueva' },
    { href: '/curriculo', label: 'Currículo MINEDUC', icon: BookOpen, active: pathname === '/curriculo' },
    { href: '/configuracion', label: 'Configuración', icon: Settings, active: pathname === '/configuracion' },
  ];

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-inner">
          <Link href="/" className="brand">
            <div className="brand-mark">OA</div>
            <div className="brand-text">
              <span className="brand-name">PlanOA</span>
              <span className="brand-sub">Rutas de Aprendizaje · v1.7.0</span>
            </div>
          </Link>

          <nav className="nav-links" aria-label="Navegación principal">
            {navItems.map(({ href, label, icon: Icon, active }) => (
              <Link key={href} href={href} className={`nav-link${active ? ' active' : ''}`}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <Icon size={15} />
                  {label}
                </span>
              </Link>
            ))}
          </nav>

          <div className="topbar-right">
            {aiStatus !== null && (
              <Link
                href="/configuracion"
                className="status-pill status-pill-link"
                title={
                  aiStatus.ready
                    ? `${PROVIDER_SHORT_LABEL[aiStatus.provider]} listo (${aiStatus.model}). Clic para configurar proveedores y claves API.`
                    : `Sin clave configurada para ${PROVIDER_SHORT_LABEL[aiStatus.provider]}. Clic para ir a Configuración.`
                }
              >
                <span className={`status-dot ${aiStatus.ready ? 'ok' : 'warn'}`} />
                {aiStatus.ready
                  ? `IA activa · ${PROVIDER_SHORT_LABEL[aiStatus.provider]}`
                  : 'Configurar IA'}
              </Link>
            )}

            <div className="user-menu">
              <span className="user-email" title={userEmail}>
                {userEmail}
              </span>
              <form action="/auth/signout" method="post">
                <button type="submit" className="btn btn-ghost btn-sm" title="Cerrar sesión">
                  <LogOut size={15} />
                  <span>Salir</span>
                </button>
              </form>
            </div>
          </div>
        </div>
      </header>

      <main className="main-container">{children}</main>

      <footer className="footer">
        PlanOA · Motor de Rutas de Aprendizaje v1.7.0 · Referencias curriculares MINEDUC (1° básico a 4° medio).
        Los resultados requieren revisión pedagógica docente.
      </footer>
    </div>
  );
}
