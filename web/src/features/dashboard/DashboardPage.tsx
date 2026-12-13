import { Link } from "react-router-dom";
import { LEVELS, useManifest } from "../../lib/manifest";
import { useProgress } from "../../lib/progress";
import { computeStats } from "../../lib/stats";
import { useAuth } from "../../lib/api";
import { recentAttempts, useQuizScores } from "../../lib/quiz";
import { Card, ErrorBox, Loading, PrimaryLink, ProgressBar, ProgressRing } from "../../components/ui";

const timeAgo = (iso: string) => {
  const mins = Math.round((Date.now() - Date.parse(iso)) / 60000);
  if (mins < 1) return "abhi";
  if (mins < 60) return `${mins} min pehle`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours} ghante pehle`;
  return `${Math.round(hours / 24)} din pehle`;
};

export function DashboardPage() {
  const { data, error, isLoading } = useManifest();
  const lessons = useProgress((s) => s.lessons);
  const user = useAuth((s) => s.user);
  const quizAttempts = useQuizScores((s) => s.attempts);
  if (isLoading) return <Loading what="Dashboard" />;
  if (error || !data) return <ErrorBox error={error} />;

  const s = computeStats(data, lessons);
  const next = s.continueWith;

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold sm:text-3xl">Namaste{user ? `, ${user.displayName}` : ""}!</h1>
        <p className="mt-1.5 text-muted">
          Level {s.currentLevel} — {LEVELS[s.currentLevel]}. {s.completed === 0 ? "Chaliye shuru karte hain." : "Jahan chhoda tha wahin se continue karo."}
        </p>
      </div>

      {next && (
        <section className="flex flex-wrap items-center gap-5 rounded-2xl border border-accent/40 bg-accent-soft px-6 py-5">
          <div className="min-w-0 flex-1 basis-80">
            <div className="text-xs tracking-widest text-accent-ink">{lessons[next.key] ? "CONTINUE LEARNING" : "START HERE"}</div>
            <div className="mt-1.5 text-xl font-semibold">{next.lesson.title}</div>
            <div className="mt-1 text-sm text-muted">
              {next.module.title} › {next.chapter.title} · {next.lesson.estimatedMinutes} min
            </div>
          </div>
          <PrimaryLink to={next.url}>{lessons[next.key] ? "Continue lesson" : "Start lesson"}</PrimaryLink>
        </section>
      )}

      <section aria-label="Progress summary" className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Card>
          <div className="text-sm text-muted">Total modules</div>
          <div className="mt-1.5 text-3xl font-bold">{s.totalModules}</div>
          <div className="text-xs text-muted">7 levels</div>
        </Card>
        <Card>
          <div className="text-sm text-muted">Completed lessons</div>
          <div className="mt-1.5 text-3xl font-bold">{s.completed}</div>
          <div className="text-xs text-muted">{s.totalLessons} mein se</div>
        </Card>
        <Card>
          <div className="text-sm text-muted">Pending lessons</div>
          <div className="mt-1.5 text-3xl font-bold">{s.pending}</div>
          <div className="text-xs text-muted">abhi tak published lessons mein</div>
        </Card>
        <Card className="flex items-center gap-4">
          <ProgressRing percent={s.percent} label={`Overall progress ${s.percent} percent`} />
          <div>
            <div className="text-sm text-muted">Overall progress</div>
            <div className="text-3xl font-bold">{s.percent}%</div>
          </div>
        </Card>
      </section>

      <Card>
        <h2 className="mb-3.5 font-semibold">Learning roadmap</h2>
        <ol className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 2xl:grid-cols-7">
          {Object.entries(LEVELS).map(([n, name]) => {
            const level = Number(n);
            const mods = s.perModule.filter((m) => m.level === level);
            const total = mods.reduce((a, m) => a + m.total, 0);
            const done = mods.reduce((a, m) => a + m.completed, 0);
            const current = level === s.currentLevel;
            const state = total === 0 ? "Coming soon" : done === total ? "Done" : current ? "In progress" : `${done}/${total}`;
            return (
              <li key={n} className={`rounded-lg p-3 ${current ? "border-2 border-accent bg-accent-soft" : "border border-line"}`}>
                <div className={`text-xs ${current ? "text-accent-ink" : "text-muted"}`}>
                  L{n}
                  {state && ` · ${state}`}
                </div>
                <div className="mt-1 text-sm font-semibold">{name}</div>
              </li>
            );
          })}
        </ol>
      </Card>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <h2 className="mb-3 font-semibold">Recently studied</h2>
          {s.recent.length === 0 ? (
            <p className="text-sm text-muted">Abhi koi lesson nahi khola. Upar se pehla lesson start karo.</p>
          ) : (
            <ul className="divide-y divide-line">
              {s.recent.map(({ ref, progress }) => (
                <li key={ref.key}>
                  <Link to={ref.url} className="flex gap-3 py-2.5 hover:text-accent-ink">
                    <span className="flex-1">{ref.lesson.title}</span>
                    <span className="text-sm text-muted">
                      {ref.module.title} · {progress.status === "Completed" ? "Completed" : timeAgo(progress.lastViewedAt)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card>
          <h2 className="mb-3 font-semibold">Module progress</h2>
          <div className="flex flex-col gap-3 text-sm">
            {s.perModule
              .filter((m) => m.total > 0)
              .map((m) => (
                <div key={m.slug}>
                  <div className="flex">
                    <Link to={`/modules/${m.slug}`} className="flex-1 hover:text-accent-ink">
                      {m.title}
                    </Link>
                    <span className="text-muted">
                      {m.completed}/{m.total}
                    </span>
                  </div>
                  <div className="mt-1.5">
                    <ProgressBar percent={(m.completed / m.total) * 100} label={`${m.title} progress`} />
                  </div>
                </div>
              ))}
            <p className="text-xs text-muted">Sirf wahi modules dikh rahe hain jinke lessons publish ho chuke hain.</p>
          </div>
        </Card>
      </div>

      <Card>
        <div className="mb-3 flex items-baseline gap-3">
          <h2 className="flex-1 font-semibold">Recent quiz scores</h2>
          <Link to="/quiz" className="text-sm text-accent-ink hover:underline">
            Saare quizzes →
          </Link>
        </div>
        <QuizScores attempts={quizAttempts} chapterTitle={(key) => {
          const [m, c] = key.split("/");
          const mod = data.modules.find((x) => x.slug === m);
          return `${mod?.chapters.find((x) => x.slug === c)?.title ?? c} · ${mod?.title ?? m}`;
        }} />
      </Card>
    </div>
  );
}

function QuizScores({ attempts, chapterTitle }: { attempts: ReturnType<typeof useQuizScores.getState>["attempts"]; chapterTitle: (key: string) => string }) {
  const recent = recentAttempts(attempts, 6);
  if (recent.length === 0) return <p className="text-sm text-muted">Abhi koi quiz nahi diya. Chapter ke lessons padhne ke baad uska quiz do.</p>;
  return (
    <ul className="divide-y divide-line">
      {recent.map((a) => {
        const pct = a.total ? Math.round((a.score / a.total) * 100) : 0;
        return (
          <li key={`${a.key}-${a.at}`}>
            <Link to={`/quiz/${a.key}`} className="flex flex-wrap gap-x-3 py-2.5 hover:text-accent-ink">
              <span className="flex-1">{chapterTitle(a.key)}</span>
              <span className="text-sm text-muted">{timeAgo(a.at)}</span>
              <span className={`w-20 text-right text-sm font-semibold ${pct >= 70 ? "text-accent-ink" : "text-warn-ink"}`}>
                {a.score}/{a.total} · {pct}%
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
