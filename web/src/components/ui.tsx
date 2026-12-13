import type { ReactNode } from "react";
import { Link } from "react-router-dom";

export function ProgressRing({ percent, size = 56, label }: { percent: number; size?: number; label: string }) {
  const r = size / 2 - 5;
  const c = 2 * Math.PI * r;
  const filled = (Math.max(0, Math.min(100, percent)) / 100) * c;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={label}>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--line)" strokeWidth="6" />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke="var(--accent)"
        strokeWidth="6"
        strokeLinecap="round"
        strokeDasharray={`${filled} ${c}`}
        transform={`rotate(-90 ${size / 2} ${size / 2})`}
      />
    </svg>
  );
}

export function ProgressBar({ percent, label }: { percent: number; label: string }) {
  return (
    <div
      className="h-1.5 rounded-full bg-line"
      role="progressbar"
      aria-label={label}
      aria-valuenow={percent}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div className="h-1.5 rounded-full bg-accent" style={{ width: `${percent}%` }} />
    </div>
  );
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-xl border border-line bg-panel p-5 ${className}`}>{children}</section>;
}

export function Crumbs({ items }: { items: { label: string; to?: string }[] }) {
  return (
    <nav aria-label="Breadcrumb" className="flex flex-wrap gap-1.5 text-sm text-muted">
      {items.map((item, i) => (
        <span key={i} className="flex gap-1.5">
          {i > 0 && <span aria-hidden="true">›</span>}
          {item.to ? (
            <Link to={item.to} className="hover:text-ink">
              {item.label}
            </Link>
          ) : (
            <span className={i === items.length - 1 ? "text-ink" : ""} aria-current={i === items.length - 1 ? "page" : undefined}>
              {item.label}
            </span>
          )}
        </span>
      ))}
    </nav>
  );
}

export function PrimaryLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link
      to={to}
      className="inline-flex h-11 items-center rounded-lg bg-accent px-5 font-semibold text-on-accent hover:opacity-90"
    >
      {children}
    </Link>
  );
}

export function Loading({ what }: { what: string }) {
  return (
    <p className="p-8 text-muted" role="status">
      {what} load ho raha hai…
    </p>
  );
}

export function ErrorBox({ error }: { error: unknown }) {
  return (
    <div role="alert" className="m-8 rounded-lg border border-danger-ink/40 bg-danger-soft p-4 text-danger-ink">
      {error instanceof Error ? error.message : "Kuch galat ho gaya"}
    </div>
  );
}

/** Plain text jismein `backticks` inline code ki tarah dikhen (JSON content ke liye). */
export function Rich({ text }: { text: string }) {
  const parts = text.split(/(`[^`]+`)/g);
  return (
    <>
      {parts.map((p, i) =>
        p.length > 2 && p.startsWith("`") && p.endsWith("`") ? (
          <code key={i} className="rounded bg-panel-2 px-1 py-0.5 font-mono text-[0.9em] [overflow-wrap:anywhere]">
            {p.slice(1, -1)}
          </code>
        ) : (
          <span key={i}>{p}</span>
        ),
      )}
    </>
  );
}
