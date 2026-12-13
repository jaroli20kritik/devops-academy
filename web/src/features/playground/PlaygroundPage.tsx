import { lazy, Suspense, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useManifest } from "../../lib/manifest";
import { useGenerated } from "../../lib/reference";
import { useTheme } from "../../lib/theme";
import { Crumbs, ErrorBox, Loading, Rich } from "../../components/ui";

const CodeEditor = lazy(() => import("./CodeEditor"));

export type PlaygroundExample = {
  id: string;
  title: string;
  module: string;
  language: string;
  fileName: string;
  summary: string;
  code: string;
  lesson?: string;
  explanations: { lines: string; text: string }[];
  output?: { kind: "recorded" | "expected"; text: string; note: string };
  checkedWith: string;
  exercises: { task: string; hint: string; solution: string }[];
};

const LANG_LABEL: Record<string, string> = { csharp: "C#", yaml: "YAML", dockerfile: "Dockerfile", shell: "Bash", bicep: "Bicep", hcl: "HCL", json: "JSON" };

const range = (lines: string): [number, number] => {
  const [a, b] = lines.split("-").map(Number);
  return [a!, b ?? a!];
};

export function PlaygroundPage() {
  const data = useGenerated<{ examples: PlaygroundExample[] }>("playground.json");
  const manifest = useManifest();
  const [params, setParams] = useSearchParams();

  if (data.isLoading || manifest.isLoading) return <Loading what="Playground" />;
  if (data.error || !data.data) return <ErrorBox error={data.error} />;

  const examples = data.data.examples;
  const current = examples.find((e) => e.id === params.get("example")) ?? examples[0]!;
  const modTitle = (slug: string) => manifest.data?.modules.find((m) => m.slug === slug)?.title ?? slug;

  return (
    <div className="mx-auto max-w-7xl">
      <Crumbs items={[{ label: "Home", to: "/" }, { label: "Code playground" }]} />
      <h1 className="mt-4 text-3xl font-bold">Code playground</h1>
      <div role="note" className="mt-3 flex gap-3 rounded-lg border border-warn-ink/40 bg-warn-soft px-4 py-3 text-sm text-warn-ink">
        <span className="h-fit shrink-0 rounded bg-warn-ink px-1.5 py-0.5 text-xs font-bold tracking-wider text-warn-soft">NOT EXECUTED</span>
        <p>
          Yahan code padho, edit karo aur samjho — browser mein kuch bhi run nahi hota. Har example ke saath likha hai ki wo kis tool se check hua (ya nahi hua). Asli run Visual
          Studio, terminal ya CI mein karo.
        </p>
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-[230px_minmax(0,1fr)]">
        <nav aria-label="Examples" className="flex gap-1 overflow-x-auto lg:flex-col lg:overflow-visible">
          {examples.map((e) => (
            <button
              key={e.id}
              type="button"
              aria-current={e.id === current.id ? "true" : undefined}
              onClick={() => setParams({ example: e.id })}
              className={`shrink-0 rounded-lg px-3 py-2 text-left text-sm ${e.id === current.id ? "bg-accent-soft font-semibold text-accent-ink" : "hover:bg-panel"}`}
            >
              <span className="block">{e.title}</span>
              <span className="text-xs text-muted">
                {LANG_LABEL[e.language] ?? e.language} · {modTitle(e.module)}
              </span>
            </button>
          ))}
        </nav>
        <ExampleView key={current.id} ex={current} moduleTitle={modTitle(current.module)} />
      </div>
    </div>
  );
}

function ExampleView({ ex, moduleTitle }: { ex: PlaygroundExample; moduleTitle: string }) {
  const dark = useTheme((s) => s.theme === "dark");
  const [code, setCode] = useState(ex.code);
  const [active, setActive] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);
  const [shown, setShown] = useState<Record<string, boolean>>({});
  const edited = code !== ex.code;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard permission nahi — user manually copy kar sakta hai */
    }
  };

  return (
    <article className="min-w-0">
      <h2 className="text-2xl font-semibold">{ex.title}</h2>
      <p className="mt-1 text-muted">
        <Rich text={ex.summary} />
      </p>
      <p className="mt-2 flex flex-wrap gap-2 text-xs">
        <span className="rounded-full bg-panel-2 px-2.5 py-1">{moduleTitle}</span>
        <span className="rounded-full bg-panel-2 px-2.5 py-1">
          Check: <Rich text={ex.checkedWith} />
        </span>
        {ex.lesson && (
          <Link to={`/modules/${ex.lesson}`} className="rounded-full bg-panel-2 px-2.5 py-1 text-accent-ink hover:underline">
            Related lesson →
          </Link>
        )}
      </p>

      <div className="mt-4 grid gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
        <section aria-label="Code editor" className="min-w-0 overflow-hidden rounded-xl border border-line">
          <div className="flex items-center gap-2 border-b border-line bg-panel px-3 py-2 text-sm">
            <span className="flex-1 truncate font-mono text-[12px]">
              {ex.fileName}
              {edited && <span className="ml-2 text-warn-ink">(edited)</span>}
            </span>
            <button type="button" onClick={copy} className="rounded px-2 py-1 hover:bg-panel-2">
              {copied ? "Copied ✓" : "Copy"}
            </button>
            <button type="button" disabled={!edited} onClick={() => setCode(ex.code)} className="rounded px-2 py-1 hover:bg-panel-2 disabled:opacity-40">
              Reset
            </button>
          </div>
          <Suspense fallback={<pre className="h-[440px] overflow-auto bg-code-bg p-4 font-mono text-[13px] text-code-ink">{code}</pre>}>
            <CodeEditor
              value={code}
              language={ex.language}
              dark={dark}
              highlight={active === null ? null : range(ex.explanations[active]!.lines)}
              onChange={setCode}
            />
          </Suspense>
        </section>

        <section aria-label="Line-by-line explanation">
          <h3 className="font-semibold">Line-by-line explanation</h3>
          <ol className="mt-2 flex flex-col gap-1.5">
            {ex.explanations.map((e, i) => (
              <li key={i}>
                <button
                  type="button"
                  aria-pressed={active === i}
                  onClick={() => setActive(active === i ? null : i)}
                  className={`w-full rounded-lg border px-3 py-2 text-left text-sm [overflow-wrap:anywhere] ${active === i ? "border-accent bg-accent-soft" : "border-line hover:bg-panel"}`}
                >
                  <span className="mr-2 font-mono text-[12px] text-accent-ink">L{e.lines}</span>
                  <Rich text={e.text} />
                </button>
              </li>
            ))}
          </ol>
          <p className="mt-2 text-xs text-muted">Explanation pe click karo — editor mein wo lines highlight hongi.</p>
        </section>
      </div>

      {ex.output && (
        <section aria-label="Output" className="mt-5">
          <h3 className="flex items-center gap-2 font-semibold">
            Output
            <span
              className={`rounded px-1.5 py-0.5 text-[11px] font-bold tracking-wider ${ex.output.kind === "recorded" ? "bg-accent text-on-accent" : "bg-warn-ink text-warn-soft"}`}
            >
              {ex.output.kind === "recorded" ? "RECORDED" : "EXPECTED — NOT RUN"}
            </span>
          </h3>
          <pre className="mt-2 overflow-x-auto rounded-lg bg-code-bg p-3 font-mono text-[13px] text-code-ink">{ex.output.text}</pre>
          <p className="mt-1 text-xs text-muted">{ex.output.note}</p>
        </section>
      )}

      <section aria-label="Exercises" className="mt-6">
        <h3 className="font-semibold">Exercises</h3>
        <ol className="mt-2 flex flex-col gap-3">
          {ex.exercises.map((x, i) => (
            <li key={i} className="rounded-xl border border-line bg-panel p-4">
              <p>
                <span className="font-semibold">{i + 1}. </span>
                <Rich text={x.task} />
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                <button
                  type="button"
                  aria-expanded={!!shown[`h${i}`]}
                  onClick={() => setShown((s) => ({ ...s, [`h${i}`]: !s[`h${i}`] }))}
                  className="h-9 rounded-lg border border-line px-3 text-sm hover:bg-panel-2"
                >
                  Hint
                </button>
                <button
                  type="button"
                  aria-expanded={!!shown[`s${i}`]}
                  onClick={() => setShown((s) => ({ ...s, [`s${i}`]: !s[`s${i}`] }))}
                  className="h-9 rounded-lg border border-line px-3 text-sm hover:bg-panel-2"
                >
                  Solution
                </button>
              </div>
              {shown[`h${i}`] && <p className="mt-2 text-sm text-muted">
                  <Rich text={x.hint} />
                </p>}
              {shown[`s${i}`] && <pre className="mt-2 overflow-x-auto rounded-lg bg-code-bg p-3 font-mono text-[12px] text-code-ink">{x.solution}</pre>}
            </li>
          ))}
        </ol>
      </section>
    </article>
  );
}
