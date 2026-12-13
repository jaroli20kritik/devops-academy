import { Link } from "react-router-dom";
import { LEVELS, useManifest } from "../../lib/manifest";
import { useProgress } from "../../lib/progress";
import { computeStats } from "../../lib/stats";
import { Card, Crumbs, ErrorBox, Loading, ProgressBar } from "../../components/ui";

export function RoadmapPage() {
  const { data, error, isLoading } = useManifest();
  const lessons = useProgress((s) => s.lessons);
  if (isLoading) return <Loading what="Roadmap" />;
  if (error || !data) return <ErrorBox error={error} />;
  const stats = computeStats(data, lessons);

  return (
    <div className="mx-auto max-w-4xl">
      <Crumbs items={[{ label: "Home", to: "/" }, { label: "Roadmap" }]} />
      <h1 className="mt-4 text-3xl font-bold">Learning roadmap</h1>
      <p className="mt-2 text-muted">7 levels, 11 modules. Har level pichhle level ke concepts pe build hota hai — prerequisites module page pe dikhte hain.</p>
      <ol className="mt-8 flex flex-col gap-5">
        {Object.entries(LEVELS).map(([n, name]) => {
          const level = Number(n);
          const mods = stats.perModule.filter((m) => m.level === level);
          return (
            <li key={n} className="flex gap-4">
              <div className="flex flex-col items-center">
                <span className={`grid size-10 shrink-0 place-items-center rounded-full font-bold ${level === stats.currentLevel ? "bg-accent text-on-accent" : "border border-line bg-panel"}`}>{n}</span>
                {level < 7 && <span className="w-px flex-1 bg-line" aria-hidden="true" />}
              </div>
              <Card className="mb-1 flex-1">
                <h2 className="font-semibold">
                  Level {n} — {name}
                  {level === stats.currentLevel && <span className="ml-2 text-sm font-normal text-accent-ink">(aap yahan ho)</span>}
                </h2>
                <ul className="mt-3 flex flex-col gap-3">
                  {mods.map((m) => (
                    <li key={m.slug}>
                      <div className="flex text-sm">
                        <Link to={`/modules/${m.slug}`} className="flex-1 hover:text-accent-ink">
                          {m.title}
                        </Link>
                        <span className="text-muted">{m.total ? `${m.completed}/${m.total} lessons` : "Coming soon"}</span>
                      </div>
                      {m.total > 0 && (
                        <div className="mt-1.5">
                          <ProgressBar percent={(m.completed / m.total) * 100} label={`${m.title} progress`} />
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              </Card>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
