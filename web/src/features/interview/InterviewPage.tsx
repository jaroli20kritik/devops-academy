import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useManifest } from "../../lib/manifest";
import { useGenerated, usePractice, type InterviewLevel, type InterviewSet } from "../../lib/reference";
import { Card, Crumbs, ErrorBox, Loading, Rich } from "../../components/ui";

const LEVELS: { id: InterviewLevel | "all"; label: string }[] = [
  { id: "all", label: "Sab" },
  { id: "basic", label: "Basic" },
  { id: "intermediate", label: "Intermediate" },
  { id: "scenario", label: "Scenario-based" },
];
const LEVEL_LABEL: Record<InterviewLevel, string> = { basic: "Basic", intermediate: "Intermediate", scenario: "Scenario" };

export function InterviewPage() {
  const data = useGenerated<{ sets: InterviewSet[] }>("interview.json");
  const manifest = useManifest();
  const [level, setLevel] = useState<InterviewLevel | "all">("all");
  const [module, setModule] = useState<string>("all");
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const ticks = usePractice((s) => s.ticks);
  const toggle = usePractice((s) => s.toggle);

  const modTitle = (slug: string) => manifest.data?.modules.find((m) => m.slug === slug)?.title ?? slug;
  const order = (manifest.data?.modules ?? []).map((m) => m.slug);
  const sets = [...(data.data?.sets ?? [])].sort((a, b) => order.indexOf(a.module) - order.indexOf(b.module));
  const questions = useMemo(
    () =>
      sets
        .filter((s) => module === "all" || s.module === module)
        .flatMap((s) => s.questions.map((q) => ({ ...q, module: s.module })))
        .filter((q) => level === "all" || q.level === level),
    [data.data, manifest.data, level, module],
  );

  if (data.isLoading || manifest.isLoading) return <Loading what="Interview questions" />;
  if (data.error || !data.data) return <ErrorBox error={data.error} />;

  const total = data.data.sets.reduce((n, s) => n + s.questions.length, 0);
  const practised = questions.filter((q) => ticks[`interview/${q.id}`]).length;
  const allOpen = questions.length > 0 && questions.every((q) => open[q.id]);

  return (
    <div className="mx-auto max-w-4xl">
      <Crumbs items={[{ label: "Home", to: "/" }, { label: "Interview prep" }]} />
      <h1 className="mt-4 text-3xl font-bold">Interview prep</h1>
      <p className="mt-1.5 text-muted">
        {total} questions, 3–5 saal experience wale .NET developers ke DevOps interviews ke hisaab se. Pehle khud jawab socho, phir answer kholo. Har lesson ke section 15–16 mein aur
        questions hain.
      </p>

      <div className="mt-5 flex flex-wrap items-center gap-3">
        <div role="group" aria-label="Level" className="flex flex-wrap gap-1.5">
          {LEVELS.map((l) => (
            <button
              key={l.id}
              type="button"
              aria-pressed={level === l.id}
              onClick={() => setLevel(l.id)}
              className={`h-10 rounded-lg border px-3 text-sm ${level === l.id ? "border-accent bg-accent-soft font-semibold text-accent-ink" : "border-line hover:bg-panel-2"}`}
            >
              {l.label}
            </button>
          ))}
        </div>
        <label>
          <span className="sr-only">Module</span>
          <select value={module} onChange={(e) => setModule(e.target.value)} className="h-10 rounded-lg border border-line bg-panel px-2 text-sm">
            <option value="all">Saare modules</option>
            {sets.map((s) => (
              <option key={s.module} value={s.module}>
                {modTitle(s.module)}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          onClick={() => setOpen(allOpen ? {} : Object.fromEntries(questions.map((q) => [q.id, true])))}
          className="ml-auto h-10 rounded-lg border border-line px-3 text-sm hover:bg-panel-2"
        >
          {allOpen ? "Saare answers chhupao" : "Saare answers dikhao"}
        </button>
      </div>
      <p className="mt-3 text-sm text-muted" role="status">
        {questions.length} questions dikh rahe hain · {practised} practice kiye
      </p>

      <ol className="mt-4 flex flex-col gap-3">
        {questions.map((q) => {
          const isOpen = !!open[q.id];
          const done = !!ticks[`interview/${q.id}`];
          return (
            <li key={q.id}>
              <Card className="!p-4">
                <div className="flex flex-wrap gap-2 text-xs">
                  <span className={`rounded-full px-2 py-0.5 ${q.level === "scenario" ? "bg-warn-soft text-warn-ink" : "bg-panel-2"}`}>{LEVEL_LABEL[q.level]}</span>
                  <span className="rounded-full bg-panel-2 px-2 py-0.5">{modTitle(q.module)}</span>
                </div>
                <h2 className="mt-2 font-semibold">
                  <Rich text={q.question} />
                </h2>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    aria-controls={`ans-${q.id}`}
                    onClick={() => setOpen((o) => ({ ...o, [q.id]: !isOpen }))}
                    className="h-9 rounded-lg border border-line px-3 text-sm hover:bg-panel-2"
                  >
                    {isOpen ? "Answer chhupao" : "Answer dikhao"}
                  </button>
                  <label className="flex h-9 items-center gap-2 rounded-lg px-2 text-sm">
                    <input type="checkbox" checked={done} onChange={() => toggle(`interview/${q.id}`)} className="size-4 accent-[var(--accent)]" />
                    Practice kiya
                  </label>
                </div>
                {isOpen && (
                  <div id={`ans-${q.id}`} className="mt-3 rounded-lg bg-panel-2 p-3.5">
                    <p>
                      <Rich text={q.answer} />
                    </p>
                    {q.followUp && (
                      <p className="mt-2 text-sm">
                        <span className="font-semibold">Follow-up jo poocha ja sakta hai: </span>
                        <Rich text={q.followUp} />
                      </p>
                    )}
                    {q.lesson && (
                      <Link to={`/modules/${q.lesson}`} className="mt-2 inline-block text-sm text-accent-ink underline underline-offset-2">
                        Detail lesson →
                      </Link>
                    )}
                  </div>
                )}
              </Card>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
