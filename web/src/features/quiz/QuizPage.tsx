import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { DIFFICULTY_LABEL, useManifest, type Difficulty } from "../../lib/manifest";
import {
  bestPercent,
  quizKey,
  scoreAttempt,
  selectQuestions,
  useQuizFile,
  useQuizScores,
  verdict,
  type DifficultyFilter,
  type QuizQuestion,
} from "../../lib/quiz";
import { Card, Crumbs, ErrorBox, Loading, Rich } from "../../components/ui";

type Stage =
  | { kind: "setup" }
  | { kind: "question"; index: number }
  | { kind: "result"; review: boolean };

const FILTERS: DifficultyFilter[] = ["all", "beginner", "intermediate", "advanced"];
const filterLabel = (f: DifficultyFilter) => (f === "all" ? "Sab levels" : DIFFICULTY_LABEL[f as Difficulty]);
const LETTERS = ["A", "B", "C", "D"];

export function QuizPage() {
  const { module = "", chapter = "" } = useParams();
  const manifest = useManifest();
  const quiz = useQuizFile(module, chapter);
  const key = quizKey(module, chapter);
  const history = useQuizScores((s) => s.attempts[key]);
  const record = useQuizScores((s) => s.record);

  const [filter, setFilter] = useState<DifficultyFilter>("all");
  const [onlyIds, setOnlyIds] = useState<string[] | null>(null);
  const [stage, setStage] = useState<Stage>({ kind: "setup" });
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const headingRef = useRef<HTMLHeadingElement>(null);

  const questions = useMemo(() => {
    const all = selectQuestions(quiz.data?.questions ?? [], onlyIds ? "all" : filter);
    return onlyIds ? all.filter((q) => onlyIds.includes(q.id)) : all;
  }, [quiz.data, filter, onlyIds]);

  // Har naye screen pe focus heading pe — keyboard aur screen reader users ke liye.
  useEffect(() => headingRef.current?.focus(), [stage]);

  const mod = manifest.data?.modules.find((m) => m.slug === module);
  const chap = mod?.chapters.find((c) => c.slug === chapter);

  if (manifest.isLoading || quiz.isLoading) return <Loading what="Quiz" />;
  if (manifest.error) return <ErrorBox error={manifest.error} />;
  if (!mod || !chap) return <ErrorBox error={new Error("Ye quiz nahi mila. Quizzes page se chapter chuno.")} />;
  if (quiz.error || !quiz.data) return <ErrorBox error={quiz.error ?? new Error("Quiz load nahi hua")} />;

  const start = (ids: string[] | null) => {
    setOnlyIds(ids);
    setAnswers({});
    setStage({ kind: "question", index: 0 });
  };

  const finish = () => {
    const r = scoreAttempt(questions, answers);
    record(key, { at: new Date().toISOString(), difficulty: onlyIds ? "all" : filter, score: r.score, total: r.total, wrong: r.wrong });
    setStage({ kind: "result", review: false });
  };

  const best = bestPercent(history);
  const firstLesson = chap.lessons[0];

  return (
    <div className="mx-auto max-w-3xl">
      <Crumbs
        items={[
          { label: "Home", to: "/" },
          { label: "Quizzes", to: "/quiz" },
          { label: mod.title, to: `/modules/${mod.slug}?level=${chap.difficulty}` },
          { label: chap.title },
        ]}
      />
      <h1 ref={headingRef} tabIndex={-1} className="mt-4 text-3xl font-bold outline-none">
        Quiz: {chap.title}
      </h1>
      <p className="mt-1.5 text-muted">
        {mod.title} · {quiz.data.questions.length} questions · scores is browser mein save hote hain
      </p>

      {stage.kind === "setup" && (
        <Setup
          all={quiz.data.questions}
          filter={filter}
          setFilter={setFilter}
          best={best}
          attempts={history?.length ?? 0}
          lastWrong={history?.at(-1)?.wrong ?? []}
          onStart={() => start(null)}
          onRetryWrong={(ids) => start(ids)}
        />
      )}

      {stage.kind === "question" && questions[stage.index] && (
        <QuestionScreen
          key={questions[stage.index]!.id}
          q={questions[stage.index]!}
          number={stage.index + 1}
          total={questions.length}
          chosen={answers[questions[stage.index]!.id]}
          onChoose={(i) => setAnswers((a) => ({ ...a, [questions[stage.index]!.id]: i }))}
          onNext={() => (stage.index + 1 < questions.length ? setStage({ kind: "question", index: stage.index + 1 }) : finish())}
          isLast={stage.index + 1 === questions.length}
        />
      )}

      {stage.kind === "result" && (
        <Result
          questions={questions}
          answers={answers}
          review={stage.review}
          onReview={() => setStage({ kind: "result", review: true })}
          onRetry={() => start(onlyIds)}
          onRetryWrong={(ids) => start(ids)}
          onSetup={() => {
            setOnlyIds(null);
            setStage({ kind: "setup" });
          }}
          chapterUrl={`/modules/${mod.slug}?level=${chap.difficulty}`}
          firstLessonUrl={firstLesson ? `/modules/${mod.slug}/${chap.slug}/${firstLesson.slug}` : null}
        />
      )}
    </div>
  );
}

function Setup(props: {
  all: QuizQuestion[];
  filter: DifficultyFilter;
  setFilter: (f: DifficultyFilter) => void;
  best: number | null;
  attempts: number;
  lastWrong: string[];
  onStart: () => void;
  onRetryWrong: (ids: string[]) => void;
}) {
  const count = (f: DifficultyFilter) => selectQuestions(props.all, f).length;
  return (
    <Card className="mt-6">
      <fieldset>
        <legend className="font-semibold">Level chuno</legend>
        <div className="mt-3 flex flex-wrap gap-2">
          {FILTERS.map((f) => (
            <button
              key={f}
              type="button"
              aria-pressed={props.filter === f}
              disabled={count(f) === 0}
              onClick={() => props.setFilter(f)}
              className={`h-10 rounded-lg border px-3.5 text-sm disabled:opacity-40 ${props.filter === f ? "border-accent bg-accent-soft font-semibold text-accent-ink" : "border-line hover:bg-panel-2"}`}
            >
              {filterLabel(f)} ({count(f)})
            </button>
          ))}
        </div>
      </fieldset>
      <p className="mt-4 text-sm text-muted">
        Ek screen pe ek question. Answer chunte hi sahi jawab aur explanation dikhega. Keyboard: 1–4 option chunne ke liye, Enter next ke liye.
      </p>
      {props.attempts > 0 && (
        <p className="mt-2 text-sm">
          Pichle attempts: {props.attempts} · Best score: <strong>{props.best}%</strong>
        </p>
      )}
      <div className="mt-5 flex flex-wrap gap-3">
        <button type="button" onClick={props.onStart} className="h-11 rounded-lg bg-accent px-5 font-semibold text-on-accent hover:opacity-90">
          Quiz start karo
        </button>
        {props.lastWrong.length > 0 && (
          <button type="button" onClick={() => props.onRetryWrong(props.lastWrong)} className="h-11 rounded-lg border border-line px-4 hover:bg-panel-2">
            Pichli baar ke galat ({props.lastWrong.length}) dobara
          </button>
        )}
      </div>
    </Card>
  );
}

function QuestionScreen(props: {
  q: QuizQuestion;
  number: number;
  total: number;
  chosen: number | undefined;
  onChoose: (i: number) => void;
  onNext: () => void;
  isLast: boolean;
}) {
  const { q, chosen } = props;
  const answered = chosen !== undefined;
  const nextRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (answered) nextRef.current?.focus();
  }, [answered]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const n = Number(e.key);
      if (!answered && n >= 1 && n <= q.options.length) props.onChoose(n - 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  return (
    <Card className="mt-6">
      <div className="flex items-center gap-3 text-sm text-muted">
        <span>
          Question {props.number} / {props.total}
        </span>
        <span className="rounded-full bg-panel-2 px-2.5 py-0.5">{DIFFICULTY_LABEL[q.difficulty]}</span>
      </div>
      <div className="mt-2 h-1.5 rounded-full bg-line" aria-hidden="true">
        <div className="h-1.5 rounded-full bg-accent" style={{ width: `${((props.number - 1) / props.total) * 100}%` }} />
      </div>
      <h2 className="mt-4 text-lg font-semibold" id={`q-${q.id}`}>
        {q.question}
      </h2>
      <div role="radiogroup" aria-labelledby={`q-${q.id}`} className="mt-4 flex flex-col gap-2.5">
        {q.options.map((opt, i) => {
          const isCorrect = i === q.correctIndex;
          const isChosen = i === chosen;
          const tone = !answered
            ? "border-line hover:border-accent hover:bg-panel-2"
            : isCorrect
              ? "border-accent bg-accent-soft"
              : isChosen
                ? "border-danger-ink/60 bg-danger-soft"
                : "border-line opacity-70";
          return (
            <button
              key={i}
              type="button"
              role="radio"
              aria-checked={isChosen}
              disabled={answered}
              onClick={() => props.onChoose(i)}
              className={`flex min-h-12 items-start gap-3 rounded-lg border px-3.5 py-2.5 text-left ${tone}`}
            >
              <span className="mt-0.5 w-5 shrink-0 font-mono text-sm text-muted">{LETTERS[i]}</span>
              <span className="flex-1">{opt}</span>
              {answered && isCorrect && <span className="text-sm font-semibold text-accent-ink">Sahi jawab</span>}
              {answered && isChosen && !isCorrect && <span className="text-sm font-semibold text-danger-ink">Aapka jawab</span>}
            </button>
          );
        })}
      </div>

      {answered && (
        <div role="status" className={`mt-4 rounded-lg p-3.5 ${chosen === q.correctIndex ? "bg-accent-soft" : "bg-danger-soft"}`}>
          <p className={`font-semibold ${chosen === q.correctIndex ? "text-accent-ink" : "text-danger-ink"}`}>
            {chosen === q.correctIndex ? "Sahi!" : `Galat — sahi jawab ${LETTERS[q.correctIndex]} hai.`}
          </p>
          <p className="mt-1">
            <Rich text={q.explanation} />
          </p>
        </div>
      )}

      <div className="mt-5 flex justify-end">
        <button
          ref={nextRef}
          type="button"
          disabled={!answered}
          onClick={props.onNext}
          className="h-11 rounded-lg bg-accent px-5 font-semibold text-on-accent hover:opacity-90 disabled:opacity-40"
        >
          {props.isLast ? "Result dekho" : "Next question →"}
        </button>
      </div>
    </Card>
  );
}

function Result(props: {
  questions: QuizQuestion[];
  answers: Record<string, number>;
  review: boolean;
  onReview: () => void;
  onRetry: () => void;
  onRetryWrong: (ids: string[]) => void;
  onSetup: () => void;
  chapterUrl: string;
  firstLessonUrl: string | null;
}) {
  const r = scoreAttempt(props.questions, props.answers);
  const wrongQs = props.questions.filter((q) => r.wrong.includes(q.id));
  const btn = "h-11 rounded-lg border border-line px-4 hover:bg-panel-2";
  return (
    <>
      <Card className="mt-6">
        <div className="flex flex-wrap items-center gap-5">
          <div className="text-5xl font-bold" aria-label={`Score ${r.score} out of ${r.total}`}>
            {r.score}/{r.total}
          </div>
          <div>
            <div className="text-2xl font-semibold">{r.percent}%</div>
            <p className="text-muted">{verdict(r.percent)}</p>
          </div>
        </div>
        <div className="mt-5 flex flex-wrap gap-3">
          {wrongQs.length > 0 && !props.review && (
            <button type="button" onClick={props.onReview} className="h-11 rounded-lg bg-accent px-5 font-semibold text-on-accent hover:opacity-90">
              Galat answers review karo ({wrongQs.length})
            </button>
          )}
          {wrongQs.length > 0 && (
            <button type="button" onClick={() => props.onRetryWrong(r.wrong)} className={btn}>
              Sirf galat wale dobara
            </button>
          )}
          <button type="button" onClick={props.onRetry} className={btn}>
            Poora quiz dobara
          </button>
          <button type="button" onClick={props.onSetup} className={btn}>
            Level badlo
          </button>
          <Link to={props.chapterUrl} className={`${btn} inline-flex items-center`}>
            Chapter pe wapas
          </Link>
        </div>
      </Card>

      {props.review && (
        <section aria-label="Galat answers" className="mt-6 flex flex-col gap-4">
          <h2 className="text-xl font-semibold">Galat answers</h2>
          {wrongQs.map((q) => {
            const chosen = props.answers[q.id];
            return (
              <Card key={q.id}>
                <p className="text-sm text-muted">{DIFFICULTY_LABEL[q.difficulty]}</p>
                <h3 className="mt-1 font-semibold">{q.question}</h3>
                <p className="mt-2 text-danger-ink">
                  Aapka jawab: {chosen === undefined ? "—" : `${LETTERS[chosen]}. ${q.options[chosen]}`}
                </p>
                <p className="mt-1 text-accent-ink">
                  Sahi jawab: {LETTERS[q.correctIndex]}. {q.options[q.correctIndex]}
                </p>
                <p className="mt-2">
                  <Rich text={q.explanation} />
                </p>
              </Card>
            );
          })}
          {props.firstLessonUrl && (
            <p className="text-sm text-muted">
              Concepts dobara padhne ke liye{" "}
              <Link to={props.firstLessonUrl} className="text-accent-ink underline underline-offset-2">
                chapter ka pehla lesson
              </Link>{" "}
              kholo.
            </p>
          )}
        </section>
      )}
    </>
  );
}
