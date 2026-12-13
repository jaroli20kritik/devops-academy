import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { useManifest } from "../lib/manifest";
import { useProgress } from "../lib/progress";
import { computeStats } from "../lib/stats";
import { useTheme } from "../lib/theme";
import { useAuth } from "../lib/api";
import { endSession } from "../lib/sync";
import { SearchBox } from "../features/search/SearchBox";
import { ProgressRing } from "../components/ui";

const navClass = ({ isActive }: { isActive: boolean }) =>
  `flex min-h-10 items-center gap-2.5 rounded-lg px-3 text-sm ${
    isActive ? "bg-accent-soft font-semibold text-accent-ink" : "text-ink/85 hover:bg-panel hover:text-ink"
  }`;

function Logo() {
  return (
    <Link to="/" className="flex items-center gap-2.5 px-3 pb-4 pt-1">
      <svg width="28" height="28" viewBox="0 0 28 28" aria-hidden="true">
        <rect x="1" y="1" width="26" height="26" rx="7" fill="none" stroke="var(--accent)" strokeWidth="2" />
        <path d="M8 18l4-4-4-4M14 19h6" fill="none" stroke="var(--accent)" strokeWidth="2" strokeLinecap="round" />
      </svg>
      <span className="leading-tight">
        <span className="block text-[15px] font-bold">DevOps Academy</span>
        <span className="block text-xs text-muted">Zero to Advanced</span>
      </span>
    </Link>
  );
}

function Sidebar() {
  const { data } = useManifest();
  const lessons = useProgress((s) => s.lessons);
  const stats = data ? computeStats(data, lessons) : null;

  return (
    <nav aria-label="Main" className="flex flex-col gap-0.5">
      <Logo />
      <NavLink to="/" end className={navClass}>
        Dashboard
      </NavLink>
      <NavLink to="/roadmap" className={navClass}>
        Roadmap
      </NavLink>
      <div className="px-3 pb-1.5 pt-4 text-[11px] tracking-widest text-muted">MODULES</div>
      {stats?.perModule.map((m) => (
        <NavLink key={m.slug} to={`/modules/${m.slug}`} className={navClass}>
          <span className="flex-1 truncate">{m.title}</span>
          {m.total > 0 ? (
            <ProgressRing size={22} percent={(m.completed / m.total) * 100} label={`${m.completed} of ${m.total} lessons complete`} />
          ) : (
            <span className="text-xs text-muted">L{m.level}</span>
          )}
        </NavLink>
      ))}
      <div className="px-3 pb-1.5 pt-4 text-[11px] tracking-widest text-muted">PRACTICE</div>
      <NavLink to="/quiz" className={navClass}>
        Quizzes
      </NavLink>
      <NavLink to="/terminal" className={navClass}>
        Terminal
      </NavLink>
      <NavLink to="/playground" className={navClass}>
        Playground
      </NavLink>
      <NavLink to="/project" className={navClass}>
        EMS Project
      </NavLink>
      <NavLink to="/assignments" className={navClass}>
        Assignments
      </NavLink>
      <NavLink to="/glossary" className={navClass}>
        Glossary
      </NavLink>
      <NavLink to="/interview" className={navClass}>
        Interview prep
      </NavLink>
    </nav>
  );
}

function ThemeButton() {
  const { theme, toggle } = useTheme();
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={theme === "dark" ? "Light mode on karo" : "Dark mode on karo"}
      className="grid size-11 place-items-center rounded-lg border border-line bg-panel hover:bg-panel-2"
    >
      {theme === "dark" ? (
        <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="12" cy="12" r="4" fill="none" stroke="currentColor" strokeWidth="2" />
          <path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.4 1.4M17.6 17.6L19 19M5 19l1.4-1.4M17.6 6.4L19 5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
      ) : (
        <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M21 13A9 9 0 1111 3a7 7 0 0010 10z" fill="none" stroke="currentColor" strokeWidth="2" />
        </svg>
      )}
    </button>
  );
}

function Account() {
  const user = useAuth((s) => s.user);
  if (!user) {
    return (
      <Link to="/login" className="inline-flex h-11 items-center rounded-lg border border-line bg-panel px-4 text-sm font-medium hover:bg-panel-2">
        Login
      </Link>
    );
  }
  const initials = user.displayName
    .split(/\s+/)
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  return (
    <div className="flex items-center gap-2">
      <span className="grid size-11 place-items-center rounded-full border border-line bg-panel-2 text-sm font-semibold" title={user.email} aria-label={`Logged in as ${user.displayName}`}>
        {initials}
      </span>
      <button type="button" onClick={() => void endSession()} className="h-11 rounded-lg px-3 text-sm text-muted hover:text-ink">
        Logout
      </button>
    </div>
  );
}

export function Layout() {
  const [open, setOpen] = useState(false);
  const location = useLocation();
  const user = useAuth((s) => s.user);
  useEffect(() => setOpen(false), [location.pathname]);

  return (
    <div className="min-h-screen bg-bg text-ink lg:flex">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded focus:bg-panel focus:p-2">
        Skip to content
      </a>

      <aside className="hidden w-64 shrink-0 border-r border-line bg-panel-2 px-3.5 py-5 lg:block">
        <div className="sticky top-5">
          <Sidebar />
        </div>
      </aside>

      {open && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <button type="button" aria-label="Menu band karo" className="absolute inset-0 bg-black/50" onClick={() => setOpen(false)} />
          <div className="absolute inset-y-0 left-0 w-72 overflow-y-auto border-r border-line bg-panel-2 px-3.5 py-5">
            <Sidebar />
          </div>
        </div>
      )}

      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-30 flex flex-wrap items-center gap-3 border-b border-line bg-bg/90 px-4 py-3 backdrop-blur sm:px-8">
          <button
            type="button"
            className="grid size-11 place-items-center rounded-lg border border-line bg-panel lg:hidden"
            aria-label="Menu kholo"
            onClick={() => setOpen(true)}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M4 6h16M4 12h16M4 18h16" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
          </button>
          <SearchBox />
          <div className="ml-auto flex items-center gap-2">
            {!user && <span className="hidden rounded-full border border-dashed border-line px-2.5 py-1 text-xs text-muted sm:inline">Guest mode — progress is browser mein</span>}
            <ThemeButton />
            <Account />
          </div>
        </header>
        <main id="main" className="px-4 pb-16 pt-6 sm:px-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
