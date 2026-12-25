'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { BookOpen, FilePlus2, FolderKanban, LogOut } from 'lucide-react';
import { useEffect, useState } from 'react';

interface AppShellProps {
  userEmail: string;
  children: React.ReactNode;
}

export default function AppShell({ userEmail, children }: AppShellProps) {
  const pathname = usePathname();
  const [openaiReady, setOpenaiReady] = useState<boolean | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/status')
      .then((res) => res.json())
      .then((data) => {
        if (active && typeof data?.openaiConfigured === 'boolean') {
          setOpenaiReady(data.openaiConfigured);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const navItems = [
    { href: '/', label: 'Mis Rutas', icon: FolderKanban, active: pathname === '/' || pathname.startsWith('/rutas/') },
    { href: '/nueva', label: 'Nueva Ruta', icon: FilePlus2, active: pathname === '/nueva' },
    { href: '/curriculo', label: 'Currículo MINEDUC', icon: BookOpen, active: pathname === '/curriculo' },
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
            {openaiReady !== null && (
              <span
                className="status-pill"
                title={
                  openaiReady
                    ? 'OPENAI_API_KEY configurada en el servidor'
                    : 'Falta OPENAI_API_KEY en el servidor (los modos Validar, Preparar, Demo y Word funcionan sin clave)'
                }
              >
                <span className={`status-dot ${openaiReady ? 'ok' : 'warn'}`} />
                {openaiReady ? 'IA activa' : 'IA sin clave'}
              </span>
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
        PlanOA · Motor de Rutas de Aprendizaje v1.7.0 · Referencias curriculares MINEDUC (7° básico a 2° medio).
        Los resultados requieren revisión pedagógica docente.
      </footer>
    </div>
  );
}
