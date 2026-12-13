import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { normalize, prepareSet, runCommand, type RunResult, type TermSet, type TerminalModeName } from "../../lib/terminal";
import { Crumbs, ErrorBox, Loading, Rich } from "../../components/ui";

const MODES: { id: TerminalModeName; label: string }[] = [
  { id: "git", label: "Git" },
  { id: "docker", label: "Docker" },
  { id: "kubectl", label: "kubectl" },
  { id: "linux", label: "Linux" },
];

type Line = { kind: "input" | "output" | "error" | "info"; text: string };

/** Poore kiye challenges browser mein yaad rehte hain. */
export const useChallengeProgress = create<{ done: Record<string, true>; markDone: (key: string) => void; reset: () => void }>()(
  persist(
    (set) => ({
      done: {},
      markDone: (key) => set((s) => ({ done: { ...s.done, [key]: true } })),
      reset: () => set({ done: {} }),
    }),
    { name: "dla-terminal-challenges", version: 1 },
  ),
);

function useTermSet(mode: TerminalModeName) {
  return useQuery({
    queryKey: ["terminal", mode],
    staleTime: Infinity,
    queryFn: async (): Promise<TermSet> => {
      const res = await fetch(`${import.meta.env.BASE_URL}generated/terminal/${mode}.json`);
      if (!res.ok) throw new Error(`Terminal commands load nahi hue (HTTP ${res.status})`);
      return prepareSet(await res.json());
    },
  });
}

const lessonUrl = (key: string) => `/modules/${key}`;

export function TerminalPage() {
  const [params, setParams] = useSearchParams();
  const mode = (MODES.some((m) => m.id === params.get("mode")) ? params.get("mode") : "git") as TerminalModeName;
  const set = useTermSet(mode);

  return (
    <div className="mx-auto max-w-6xl">
      <Crumbs items={[{ label: "Home", to: "/" }, { label: "Practice terminal" }]} />
      <h1 className="mt-4 text-3xl font-bold">Practice terminal</h1>
      <div role="note" className="mt-3 flex gap-3 rounded-lg border border-warn-ink/40 bg-warn-soft px-4 py-3 text-warn-ink">
        <span className="shrink-0 rounded bg-warn-ink px-1.5 py-0.5 text-xs font-bold tracking-wider text-warn-soft">SIMULATED</span>
        <p className="text-sm">
          Ye asli terminal nahi hai. Koi bhi command aapki machine, cluster ya server pe run nahi hoti — output pehle se likhe samples hain (asli tools jaisa format). Asli practice
          apni machine pe karo.
        </p>
      </div>

      <div role="tablist" aria-label="Terminal mode" className="mt-5 flex gap-1 border-b border-line">
        {MODES.map((m) => (
          <button
            key={m.id}
            type="button"
            role="tab"
            aria-selected={m.id === mode}
            onClick={() => setParams({ mode: m.id })}
            className={`h-11 border-b-2 px-4 ${m.id === mode ? "border-accent font-semibold text-accent-ink" : "border-transparent text-muted hover:text-ink"}`}
          >
            {m.label}
          </button>
        ))}
      </div>

      {set.isLoading && <Loading what="Commands" />}
      {set.error && <ErrorBox error={set.error} />}
      {set.data && <TerminalSession key={mode} set={set.data} />}
    </div>
  );
}

function TerminalSession({ set }: { set: TermSet }) {
  const [state, setState] = useState<string[]>(set.initialState);
  const [lines, setLines] = useState<Line[]>([{ kind: "info", text: `${set.intro}\n\`help\` likho ya right side se challenge chuno.` }]);
  const [input, setInput] = useState("");
  const [history, setHistory] = useState<string[]>([]);
  const [histPos, setHistPos] = useState<number | null>(null);
  const [last, setLast] = useState<Extract<RunResult, { kind: "command" }> | null>(null);
  const [panel, setPanel] = useState<"challenge" | "explain" | "commands">("challenge");
  const [challengeId, setChallengeId] = useState(set.challenges[0]?.id ?? "");
  const [stepIndex, setStepIndex] = useState(0);
  const [hint, setHint] = useState(false);
  const done = useChallengeProgress((s) => s.done);
  const markDone = useChallengeProgress((s) => s.markDone);
  const inputRef = useRef<HTMLInputElement>(null);
  const screenRef = useRef<HTMLDivElement>(null);

  const challenge = set.challenges.find((c) => c.id === challengeId);
  const examples = useMemo(() => {
    const seen = new Set<string>();
    return set.commands.filter((c) => (seen.has(c.match) ? false : (seen.add(c.match), true)));
  }, [set]);

  useEffect(() => {
    screenRef.current?.scrollTo?.({ top: screenRef.current.scrollHeight });
  }, [lines]);

  const run = (raw: string) => {
    const cmd = normalize(raw);
    const r = runCommand(set, state, raw);
    setState(r.state);
    setHistPos(null);
    if (cmd) setHistory((h) => [...h, cmd].slice(-50));
    if (r.kind === "clear") {
      setLines([]);
      return;
    }
    const next: Line[] = [{ kind: "input", text: cmd }];
    if (r.kind === "help") next.push({ kind: "info", text: r.output });
    if (r.kind === "unknown") next.push({ kind: "error", text: r.output });
    if (r.kind === "command") {
      if (r.output) next.push({ kind: r.ok ? "output" : "error", text: r.output });
      setLast(r);
      if (panel === "commands") setPanel("explain");
      const step = challenge?.steps[stepIndex];
      if (challenge && step && r.ok && r.commandId === step.expect) {
        setHint(false);
        if (stepIndex + 1 >= challenge.steps.length) {
          markDone(`${set.mode}/${challenge.id}`);
          next.push({ kind: "info", text: `✓ Challenge "${challenge.title}" poora!` });
        }
        setStepIndex(stepIndex + 1);
      }
    }
    setLines((l) => [...l, ...next].slice(-300));
  };

  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      run(input);
      setInput("");
    } else if (e.key === "ArrowUp" && history.length) {
      e.preventDefault();
      const pos = histPos === null ? history.length - 1 : Math.max(0, histPos - 1);
      setHistPos(pos);
      setInput(history[pos]!);
    } else if (e.key === "ArrowDown" && histPos !== null) {
      e.preventDefault();
      const pos = histPos + 1;
      if (pos >= history.length) {
        setHistPos(null);
        setInput("");
      } else {
        setHistPos(pos);
        setInput(history[pos]!);
      }
    } else if (e.key === "Tab" && input.trim()) {
      const match = examples.map((c) => c.example).find((ex) => ex.startsWith(input.trimStart()));
      if (match) {
        e.preventDefault();
        setInput(match);
      }
    } else if (e.key === "l" && e.ctrlKey) {
      e.preventDefault();
      setLines([]);
    }
  };

  const reset = () => {
    setState(set.initialState);
    setLines([{ kind: "info", text: "Terminal reset — state shuru jaisa." }]);
    setLast(null);
    setStepIndex(0);
    setHint(false);
    inputRef.current?.focus();
  };

  const chooseChallenge = (id: string) => {
    setChallengeId(id);
    setStepIndex(0);
    setHint(false);
  };

  const tabBtn = (id: typeof panel, label: string) => (
    <button
      type="button"
      role="tab"
      aria-selected={panel === id}
      onClick={() => setPanel(id)}
      className={`h-10 flex-1 border-b-2 text-sm ${panel === id ? "border-accent font-semibold text-accent-ink" : "border-transparent text-muted hover:text-ink"}`}
    >
      {label}
    </button>
  );

  return (
    <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
      <section aria-label={`${set.title} simulated terminal`} className="flex min-h-[420px] flex-col overflow-hidden rounded-xl border border-line bg-code-bg text-code-ink">
        <div className="flex items-center gap-2 border-b border-white/10 px-3 py-2 text-xs">
          <span className="rounded bg-warn-ink px-1.5 py-0.5 font-bold tracking-wider text-warn-soft">SIMULATED</span>
          <span className="flex-1 truncate opacity-70">{set.title} · sample outputs</span>
          <button type="button" onClick={reset} className="rounded px-2 py-1 opacity-80 hover:bg-white/10 hover:opacity-100">
            Reset
          </button>
        </div>
        <div
          ref={screenRef}
          role="log"
          aria-live="polite"
          onClick={() => inputRef.current?.focus()}
          className="h-[420px] flex-1 overflow-y-auto px-4 py-3 font-mono text-[13px] leading-relaxed lg:h-[520px]"
        >
          {lines.map((l, i) => (
            <pre
              key={i}
              className={`whitespace-pre-wrap break-words ${l.kind === "input" ? "mt-2 text-white" : l.kind === "error" ? "text-[#fca5a5]" : l.kind === "info" ? "italic text-[#93c5fd]" : ""}`}
            >
              {l.kind === "input" ? (
                <>
                  <span className="text-[#5eead4]">{set.prompt}</span> {l.text}
                </>
              ) : (
                l.text
              )}
            </pre>
          ))}
          <div className="mt-2 flex items-center gap-2">
            <label htmlFor="term-input" className="shrink-0 text-[#5eead4]">
              {set.prompt}
            </label>
            <input
              id="term-input"
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={onKey}
              autoComplete="off"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              aria-label="Command likho aur Enter dabao"
              className="min-w-0 flex-1 bg-transparent text-white caret-[#5eead4] outline-none"
            />
          </div>
        </div>
      </section>

      <aside className="flex flex-col rounded-xl border border-line bg-panel">
        <div role="tablist" aria-label="Terminal help" className="flex border-b border-line px-2">
          {tabBtn("challenge", "Challenge")}
          {tabBtn("explain", "Explanation")}
          {tabBtn("commands", "Commands")}
        </div>
        <div role="tabpanel" className="max-h-[540px] overflow-y-auto p-4 text-sm">
          {panel === "challenge" && (
            <div>
              <label htmlFor="challenge" className="text-xs tracking-widest text-muted">
                GUIDED CHALLENGE
              </label>
              <select
                id="challenge"
                value={challengeId}
                onChange={(e) => chooseChallenge(e.target.value)}
                className="mt-1 h-10 w-full rounded-lg border border-line bg-panel-2 px-2"
              >
                {set.challenges.map((c) => (
                  <option key={c.id} value={c.id}>
                    {done[`${set.mode}/${c.id}`] ? "✓ " : ""}
                    {c.title}
                  </option>
                ))}
              </select>
              {challenge && (
                <>
                  <p className="mt-3">
                    <Rich text={challenge.goal} />
                  </p>
                  <ol className="mt-3 flex flex-col gap-2">
                    {challenge.steps.map((st, i) => (
                      <li
                        key={i}
                        aria-current={i === stepIndex ? "step" : undefined}
                        className={`flex gap-2 rounded-lg px-2.5 py-2 ${i === stepIndex ? "bg-accent-soft" : ""} ${i < stepIndex ? "text-muted line-through" : ""}`}
                      >
                        <span className="w-5 shrink-0">{i < stepIndex ? "✓" : `${i + 1}.`}</span>
                        <span>{st.task}</span>
                      </li>
                    ))}
                  </ol>
                  {stepIndex < challenge.steps.length ? (
                    <div className="mt-3">
                      {hint ? (
                        <button
                          type="button"
                          onClick={() => {
                            setInput(challenge.steps[stepIndex]!.hint);
                            inputRef.current?.focus();
                          }}
                          className="w-full rounded-lg bg-code-bg px-3 py-2 text-left font-mono text-[12px] text-code-ink"
                          title="Click karke terminal mein daalo"
                        >
                          {challenge.steps[stepIndex]!.hint}
                        </button>
                      ) : (
                        <button type="button" onClick={() => setHint(true)} className="h-9 rounded-lg border border-line px-3 hover:bg-panel-2">
                          Hint dikhao
                        </button>
                      )}
                    </div>
                  ) : (
                    <p role="status" className="mt-3 rounded-lg bg-accent-soft px-3 py-2 font-semibold text-accent-ink">
                      Challenge poora! Agla challenge chuno.
                    </p>
                  )}
                  <p className="mt-3 text-xs text-muted">Kuch atak jaye to upar Reset dabao — challenges ek ke baad ek state aage le jaate hain.</p>
                </>
              )}
            </div>
          )}

          {panel === "explain" &&
            (last ? (
              <div>
                <p className="font-mono text-[12px] text-muted">{last.commandId}</p>
                {!last.ok && <p className="mt-1 font-semibold text-danger-ink">Error — is state mein command nahi chali</p>}
                <p className="mt-2">
                  <Rich text={last.explanation} />
                </p>
                {last.errors.length > 0 && (
                  <>
                    <h3 className="mt-4 font-semibold">Common errors</h3>
                    <ul className="mt-2 flex flex-col gap-2">
                      {last.errors.map((er, i) => (
                        <li key={i} className="rounded-lg bg-panel-2 p-2.5">
                          <code className="text-[12px] text-danger-ink">{er.problem}</code>
                          <p className="mt-1">
                            <Rich text={er.fix} />
                          </p>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
                {last.lesson && (
                  <Link to={lessonUrl(last.lesson)} className="mt-4 inline-block text-accent-ink underline underline-offset-2">
                    Ye command lesson mein padho →
                  </Link>
                )}
              </div>
            ) : (
              <p className="text-muted">Koi command chalao — uska matlab, common errors aur related lesson yahan dikhega.</p>
            ))}

          {panel === "commands" && (
            <ul className="flex flex-col gap-1">
              {examples.map((c) => (
                <li key={c.id}>
                  <button
                    type="button"
                    onClick={() => {
                      setInput(c.example);
                      inputRef.current?.focus();
                    }}
                    className="w-full rounded px-2 py-1.5 text-left font-mono text-[12px] hover:bg-panel-2"
                  >
                    {c.example}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </aside>
    </div>
  );
}
