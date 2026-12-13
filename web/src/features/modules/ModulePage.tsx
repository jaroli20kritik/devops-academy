import { Link, useParams, useSearchParams } from "react-router-dom";
import { DIFFICULTY_LABEL, LEVELS, lessonKey, useManifest, type Difficulty } from "../../lib/manifest";
import { useProgress } from "../../lib/progress";
import { Card, Crumbs, ErrorBox, Loading, ProgressBar } from "../../components/ui";

const TABS: Difficulty[] = ["beginner", "intermediate", "advanced"];

export function ModulePage() {
  const { module: slug } = useParams();
  const [params, setParams] = useSearchParams();
  const tab = (TABS.includes(params.get("level") as Difficulty) ? params.get("level") : "beginner") as Difficulty;
  const { data, error, isLoading } = useManifest();
  const lessons = useProgress((s) => s.lessons);
  if (isLoading) return <Loading what="Module" />;
  if (error || !data) return <ErrorBox error={error} />;

  const mod = data.modules.find((m) => m.slug === slug);
  if (!mod) return <ErrorBox error={new Error(`Module "${slug}" nahi mila`)} />;
  const prereqs = mod.prerequisites.map((p) => data.modules.find((m) => m.slug === p)).filter((m) => !!m);
  const chapters = mod.chapters.filter((c) => c.difficulty === tab);

  return (
    <div className="mx-auto max-w-5xl">
      <Crumbs items={[{ label: "Home", to: "/" }, { label: mod.title }]} />
      <h1 className="mt-4 text-3xl font-bold">{mod.title}</h1>
      <p className="mt-2 text-muted">
        Level {mod.level} — {LEVELS[mod.level]} · {mod.summary}
      </p>
      {prereqs.length > 0 && (
        <p className="mt-3 text-sm">
          <span className="text-muted">Pehle ye padh lo: </span>
          {prereqs.map((p, i) => (
            <span key={p.slug}>
              {i > 0 && ", "}
              <Link to={`/modules/${p.slug}`} className="text-accent-ink underline underline-offset-2">
                {p.title}
              </Link>
            </span>
          ))}
        </p>
      )}

      <div role="tablist" aria-label="Difficulty" className="mt-6 flex gap-1 border-b border-line">
        {TABS.map((t) => {
          const count = mod.chapters.filter((c) => c.difficulty === t).length;
          return (
            <button
              key={t}
              type="button"
              role="tab"
              aria-selected={t === tab}
              onClick={() => setParams({ level: t })}
              className={`h-11 border-b-2 px-4 ${t === tab ? "border-accent font-semibold text-accent-ink" : "border-transparent text-muted hover:text-ink"}`}
            >
              {DIFFICULTY_LABEL[t]} <span className="text-xs">({count})</span>
            </button>
          );
        })}
      </div>

      <div role="tabpanel" className="mt-6 flex flex-col gap-4">
        {chapters.length === 0 && (
          <Card>
            <p className="text-muted">
              {DIFFICULTY_LABEL[tab]} chapters abhi likhe ja rahe hain. Content module-by-module publish ho raha hai — progress ke liye Roadmap dekho.
            </p>
          </Card>
        )}
        {chapters.map((c) => {
          const done = c.lessons.filter((l) => lessons[lessonKey(mod.slug, c.slug, l.slug)]?.status === "Completed").length;
          return (
            <Card key={c.slug}>
              <div className="flex flex-wrap items-baseline gap-2">
                <h2 className="flex-1 text-lg font-semibold">
                  {c.order}. {c.title}
                </h2>
                <span className="text-sm text-muted">
                  {done}/{c.lessons.length} lessons
                  {c.quizQuestionCount > 0 && (
                    <>
                      {" · "}
                      <Link to={`/quiz/${mod.slug}/${c.slug}`} className="text-accent-ink underline underline-offset-2">
                        Quiz ({c.quizQuestionCount} Q)
                      </Link>
                    </>
                  )}
                </span>
              </div>
              <p className="mt-1 text-sm text-muted">{c.summary}</p>
              <div className="mt-3">
                <ProgressBar percent={c.lessons.length ? (done / c.lessons.length) * 100 : 0} label={`${c.title} progress`} />
              </div>
              <ol className="mt-3 divide-y divide-line">
                {c.lessons.map((l) => {
                  const st = lessons[lessonKey(mod.slug, c.slug, l.slug)]?.status;
                  return (
                    <li key={l.slug}>
                      <Link to={`/modules/${mod.slug}/${c.slug}/${l.slug}`} className="flex items-center gap-3 py-2.5 hover:text-accent-ink">
                        <span
                          aria-label={st === "Completed" ? "Completed" : st === "InProgress" ? "In progress" : "Not started"}
                          className={`size-2.5 shrink-0 rounded-full ${st === "Completed" ? "bg-accent" : st === "InProgress" ? "border-2 border-accent" : "border border-muted"}`}
                        />
                        <span className="flex-1">{l.title}</span>
                        <span className="text-sm text-muted">{l.estimatedMinutes} min</span>
                      </Link>
                    </li>
                  );
                })}
              </ol>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
