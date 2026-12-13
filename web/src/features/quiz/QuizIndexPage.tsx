import { Link } from "react-router-dom";
import { DIFFICULTY_LABEL, useManifest } from "../../lib/manifest";
import { bestPercent, quizKey, useQuizScores } from "../../lib/quiz";
import { Card, Crumbs, ErrorBox, Loading } from "../../components/ui";

export function QuizIndexPage() {
  const { data, error, isLoading } = useManifest();
  const attempts = useQuizScores((s) => s.attempts);
  if (isLoading) return <Loading what="Quizzes" />;
  if (error || !data) return <ErrorBox error={error} />;

  const all = data.modules.flatMap((m) => m.chapters.filter((c) => c.quizQuestionCount > 0).map((c) => ({ m, c })));
  const totalQ = all.reduce((a, x) => a + x.c.quizQuestionCount, 0);
  const tried = all.filter((x) => attempts[quizKey(x.m.slug, x.c.slug)]?.length).length;

  return (
    <div className="mx-auto max-w-5xl">
      <Crumbs items={[{ label: "Home", to: "/" }, { label: "Quizzes" }]} />
      <h1 className="mt-4 text-3xl font-bold">Chapter quizzes</h1>
      <p className="mt-1.5 text-muted">
        {all.length} quizzes · {totalQ} questions · {tried} attempt kiye. Har quiz mein Beginner, Intermediate aur Advanced questions hain.
      </p>

      <div className="mt-6 flex flex-col gap-4">
        {data.modules
          .filter((m) => m.chapters.some((c) => c.quizQuestionCount > 0))
          .map((m) => (
            <Card key={m.slug}>
              <h2 className="text-lg font-semibold">{m.title}</h2>
              <ul className="mt-2 divide-y divide-line">
                {m.chapters
                  .filter((c) => c.quizQuestionCount > 0)
                  .map((c) => {
                    const best = bestPercent(attempts[quizKey(m.slug, c.slug)]);
                    return (
                      <li key={c.slug}>
                        <Link to={`/quiz/${m.slug}/${c.slug}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5 hover:text-accent-ink">
                          <span className="flex-1">{c.title}</span>
                          <span className="text-sm text-muted">
                            {DIFFICULTY_LABEL[c.difficulty]} · {c.quizQuestionCount} Q
                          </span>
                          <span className={`w-24 text-right text-sm ${best === null ? "text-muted" : "font-semibold text-accent-ink"}`}>
                            {best === null ? "Not tried" : `Best ${best}%`}
                          </span>
                        </Link>
                      </li>
                    );
                  })}
              </ul>
            </Card>
          ))}
      </div>
    </div>
  );
}
