import { useEffect, useMemo, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { DIFFICULTY_LABEL, findLesson, lessonKey, useLessonBody, useManifest } from "../../lib/manifest";
import { useProgress } from "../../lib/progress";
import { recordCompleted, recordViewed } from "../../lib/sync";
import { headingsOf, LessonRenderer } from "../../content-renderer/LessonRenderer";
import { Crumbs, ErrorBox, Loading } from "../../components/ui";

function useActiveSection(ids: string[]) {
  const [active, setActive] = useState<string | null>(null);
  useEffect(() => {
    if (!ids.length || typeof IntersectionObserver === "undefined") return;
    const obs = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]) setActive(visible[0].target.id);
      },
      { rootMargin: "-80px 0px -70% 0px" },
    );
    ids.forEach((id) => {
      const el = document.getElementById(id);
      if (el) obs.observe(el);
    });
    return () => obs.disconnect();
  }, [ids]);
  return active;
}

export function LessonPage() {
  const { module = "", chapter = "", lesson = "" } = useParams();
  const key = lessonKey(module, chapter, lesson);
  const { hash } = useLocation();
  const manifest = useManifest();
  const found = manifest.data ? findLesson(manifest.data, key) : null;
  const body = useLessonBody(found?.current.lesson.contentPath);
  const status = useProgress((s) => s.lessons[key]?.status);
  const toc = useMemo(() => (body.data ? headingsOf(body.data) : []), [body.data]);
  const active = useActiveSection(useMemo(() => toc.map((t) => t.id), [toc]));

  useEffect(() => {
    if (found) recordViewed(key);
    // Sirf lesson badalne pe chalna chahiye, har render pe nahi.
  }, [key, !!found]);

  useEffect(() => {
    if (!body.data) return;
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView();
    else window.scrollTo(0, 0);
  }, [body.data, hash]);

  if (manifest.isLoading) return <Loading what="Lesson" />;
  if (manifest.error) return <ErrorBox error={manifest.error} />;
  if (!found) return <ErrorBox error={new Error("Ye lesson nahi mila. URL check karo ya sidebar se module kholo.")} />;

  const { current, previous, next } = found;
  const done = status === "Completed";

  return (
    <div className="mx-auto max-w-6xl">
      <Crumbs
        items={[
          { label: "Home", to: "/" },
          { label: current.module.title, to: `/modules/${current.module.slug}` },
          { label: DIFFICULTY_LABEL[current.chapter.difficulty], to: `/modules/${current.module.slug}?level=${current.chapter.difficulty}` },
          { label: current.chapter.title },
          { label: current.lesson.title },
        ]}
      />

      <div className="mt-6 flex flex-wrap items-start gap-8">
        <article className="min-w-0 max-w-3xl flex-[999_1_520px]">
          <h1 className="text-3xl font-bold">{current.lesson.title}</h1>
          <div className="mt-3 flex flex-wrap gap-2 text-sm">
            <span className="rounded-full bg-panel-2 px-2.5 py-1">{current.lesson.estimatedMinutes} min</span>
            <span className="rounded-full bg-panel-2 px-2.5 py-1">{DIFFICULTY_LABEL[current.chapter.difficulty]}</span>
            <span className="rounded-full bg-panel-2 px-2.5 py-1">Last verified {current.lesson.lastVerified}</span>
            {current.lesson.officialDocs.map((url) => (
              <a key={url} href={url} target="_blank" rel="noreferrer" className="rounded-full bg-panel-2 px-2.5 py-1 text-accent-ink hover:underline">
                Official docs ↗
              </a>
            ))}
            {done && <span className="rounded-full bg-accent-soft px-2.5 py-1 font-semibold text-accent-ink">Completed</span>}
          </div>

          {body.isLoading && <Loading what="Content" />}
          {body.error && <ErrorBox error={body.error} />}
          {body.data && <LessonRenderer markdown={body.data} />}

          <div className="mt-12 flex flex-wrap items-center gap-3 border-t border-line pt-6">
            {previous ? (
              <Link to={previous.url} className="inline-flex h-11 items-center rounded-lg border border-line px-4 hover:bg-panel">
                ← Previous
              </Link>
            ) : (
              <span />
            )}
            <button
              type="button"
              aria-pressed={done}
              onClick={() => recordCompleted(key, !done)}
              className={`h-11 rounded-lg border px-5 font-semibold ${done ? "border-line text-muted hover:text-ink" : "border-accent bg-accent-soft text-accent-ink hover:opacity-90"}`}
            >
              {done ? "Completed ✓ (undo)" : "Mark as Completed"}
            </button>
            {current.chapter.quizQuestionCount > 0 && next?.chapter.slug !== current.chapter.slug && (
              <Link
                to={`/quiz/${current.module.slug}/${current.chapter.slug}`}
                className="inline-flex h-11 items-center rounded-lg border border-accent px-4 font-semibold text-accent-ink hover:bg-accent-soft"
              >
                Chapter quiz do
              </Link>
            )}
            {next && (
              <Link to={next.url} className="ml-auto inline-flex h-11 items-center rounded-lg bg-accent px-4 font-semibold text-on-accent hover:opacity-90">
                Next: {next.lesson.title} →
              </Link>
            )}
          </div>
        </article>

        <aside aria-label="On this page" className="sticky top-24 hidden max-w-64 flex-[1_1_220px] lg:block">
          <div className="px-2.5 pb-2 text-[11px] tracking-widest text-muted">ON THIS PAGE</div>
          <ol className="flex max-h-[70vh] flex-col overflow-y-auto">
            {toc.map((t) => (
              <li key={t.id}>
                <a
                  href={`#${t.id}`}
                  className={`block border-l-2 px-2.5 py-1 text-[13px] ${active === t.id ? "border-accent font-semibold text-accent-ink" : "border-line text-muted hover:text-ink"}`}
                >
                  {t.text}
                </a>
              </li>
            ))}
          </ol>
          {current.chapter.quizQuestionCount > 0 && (
            <Link
              to={`/quiz/${current.module.slug}/${current.chapter.slug}`}
              className="mt-4 block rounded-lg border border-accent/40 bg-accent-soft px-3 py-2.5 text-center text-sm font-semibold text-accent-ink hover:opacity-90"
            >
              Chapter quiz ({current.chapter.quizQuestionCount} questions) →
            </Link>
          )}
        </aside>
      </div>
    </div>
  );
}
