import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { DIFFICULTY_LABEL, useManifest } from "../../lib/manifest";
import { useGenerated, usePractice, type AssignmentLesson } from "../../lib/reference";
import { Card, Crumbs, ErrorBox, Loading, ProgressBar, Rich } from "../../components/ui";

export const taskKey = (lesson: string, i: number) => `assign/${lesson}#${i}`;

export function AssignmentsPage() {
  const data = useGenerated<{ lessons: AssignmentLesson[] }>("assignments.json");
  const manifest = useManifest();
  const ticks = usePractice((s) => s.ticks);
  const toggle = usePractice((s) => s.toggle);
  const [module, setModule] = useState<string | null>(null);

  const modules = useMemo(() => {
    const order = (manifest.data?.modules ?? []).map((m) => m.slug);
    const by = new Map<string, AssignmentLesson[]>();
    for (const l of data.data?.lessons ?? []) by.set(l.module, [...(by.get(l.module) ?? []), l]);
    return [...by.entries()].sort((a, b) => order.indexOf(a[0]) - order.indexOf(b[0]));
  }, [data.data, manifest.data]);

  if (data.isLoading || manifest.isLoading) return <Loading what="Assignments" />;
  if (data.error || !data.data) return <ErrorBox error={data.error} />;

  const count = (lessons: AssignmentLesson[]) => {
    const total = lessons.reduce((n, l) => n + l.items.length, 0);
    const done = lessons.reduce((n, l) => n + l.items.filter((_, i) => ticks[taskKey(l.key, i)]).length, 0);
    return { total, done };
  };
  const all = count(data.data.lessons);
  const active = modules.find(([m]) => m === module) ?? modules[0];

  return (
    <div className="mx-auto max-w-5xl">
      <Crumbs items={[{ label: "Home", to: "/" }, { label: "Assignments" }]} />
      <h1 className="mt-4 text-3xl font-bold">Hands-on assignments</h1>
      <p className="mt-1.5 text-muted">
        Har lesson ke section 17 ke tasks, module-wise. Ye kaam apni machine pe karo; yahan sirf self-check tick karo (is browser mein save hota hai). {all.done}/{all.total} done.
      </p>

      <div className="mt-5 grid gap-5 md:grid-cols-[240px_minmax(0,1fr)]">
        <nav aria-label="Modules" className="flex flex-col gap-1">
          {modules.map(([slug, lessons]) => {
            const c = count(lessons);
            const selected = active?.[0] === slug;
            return (
              <button
                key={slug}
                type="button"
                aria-current={selected ? "true" : undefined}
                onClick={() => setModule(slug)}
                className={`rounded-lg px-3 py-2 text-left text-sm ${selected ? "bg-accent-soft font-semibold text-accent-ink" : "hover:bg-panel"}`}
              >
                <span className="block">{lessons[0]!.moduleTitle}</span>
                <span className="text-xs text-muted">
                  {c.done}/{c.total} tasks
                </span>
              </button>
            );
          })}
        </nav>

        {active && (
          <section aria-label={`${active[1][0]!.moduleTitle} assignments`} className="flex flex-col gap-4">
            <ProgressBar
              percent={count(active[1]).total ? (count(active[1]).done / count(active[1]).total) * 100 : 0}
              label={`${active[1][0]!.moduleTitle} assignments progress`}
            />
            {active[1].map((l) => (
              <Card key={l.key} className="!p-4">
                <div className="text-xs text-muted">
                  {DIFFICULTY_LABEL[l.difficulty]} · {l.chapterTitle}
                </div>
                <h2 className="mt-1 font-semibold">
                  <Link to={`${l.url}#section-17`} className="hover:text-accent-ink">
                    {l.lessonTitle}
                  </Link>
                </h2>
                <ul className="mt-2 flex flex-col gap-1.5">
                  {l.items.map((item, i) => {
                    const k = taskKey(l.key, i);
                    return (
                      <li key={k}>
                        <label className="flex cursor-pointer gap-2.5 rounded px-1 py-1 hover:bg-panel-2">
                          <input type="checkbox" checked={!!ticks[k]} onChange={() => toggle(k)} className="mt-1 size-4 shrink-0 accent-[var(--accent)]" />
                          <span className={ticks[k] ? "text-muted line-through" : ""}><Rich text={item} /></span>
                        </label>
                      </li>
                    );
                  })}
                </ul>
              </Card>
            ))}
          </section>
        )}
      </div>
    </div>
  );
}
