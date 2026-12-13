import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { useTheme } from "../lib/theme";

/** `backtick` wale hisse ko <code> mein badalta hai (custom blocks ke andar markdown nahi chalta). */
export function inlineCode(text: string): ReactNode[] {
  return text.split(/(`[^`]+`)/g).map((part, i) =>
    part.startsWith("`") && part.endsWith("`") && part.length > 1 ? (
      <code key={i} className="rounded border border-line bg-panel-2 px-1 font-mono text-[0.88em]">
        {part.slice(1, -1)}
      </code>
    ) : (
      part
    ),
  );
}

function CopyButton({ text, label = "Copy" }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={() => {
        void navigator.clipboard?.writeText(text).then(() => {
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        });
      }}
      className="h-8 rounded-md border border-line px-2.5 text-xs text-code-ink hover:bg-white/5"
    >
      {copied ? "Copied" : label}
    </button>
  );
}

function CodeFrame({ header, children }: { header: ReactNode; children: ReactNode }) {
  return (
    <div className="my-5 overflow-hidden rounded-xl border border-line bg-code-bg">
      <div className="flex flex-wrap items-center gap-2.5 border-b border-white/10 bg-white/[0.04] px-3 py-2">{header}</div>
      {children}
    </div>
  );
}

export function CodeBlock({ lang, code }: { lang: string; code: string }) {
  return (
    <CodeFrame
      header={
        <>
          <span className="font-mono text-xs text-code-ink/70">{lang || "code"}</span>
          <span className="ml-auto">
            <CopyButton text={code} />
          </span>
        </>
      }
    >
      <pre className="overflow-x-auto px-4 py-3.5 font-mono text-[13px] leading-relaxed text-code-ink">
        <code>{code}</code>
      </pre>
    </CodeFrame>
  );
}

const RECORDED_PREFIX = "#! recorded:";

/**
 * Pehli line `#! recorded: <kahan chala>` ho to output asli run se copy kiya gaya hai (RECORDED badge);
 * warna output sample hai (SIMULATED badge).
 */
export function parseTerminal(code: string): { lines: string[]; recorded: string | null } {
  const all = code.split("\n");
  const first = all[0]?.trim() ?? "";
  if (first.startsWith(RECORDED_PREFIX)) {
    return { lines: all.slice(1), recorded: first.slice(RECORDED_PREFIX.length).trim() || "verified" };
  }
  return { lines: all, recorded: null };
}

/** `$ ` se shuru lines commands hain, baaki output. */
export function TerminalBlock({ code }: { code: string }) {
  const parsed = parseTerminal(code);
  const { lines, recorded } = parsed;
  const commands = lines.filter((l) => l.startsWith("$ ")).map((l) => l.slice(2));
  const hasOutput = lines.some((l) => l.trim() && !l.startsWith("$ "));
  return (
    <CodeFrame
      header={
        <>
          {hasOutput && recorded ? (
            <>
              <span className="rounded-md bg-emerald-400 px-2 py-0.5 text-[11px] font-bold tracking-wide text-emerald-950">RECORDED OUTPUT</span>
              <span className="text-xs text-code-ink/70">Asli run: {recorded} — hashes, dates aur paths aapke alag honge</span>
            </>
          ) : hasOutput ? (
            <>
              <span className="rounded-md bg-amber-400 px-2 py-0.5 text-[11px] font-bold tracking-wide text-amber-950">SIMULATED OUTPUT</span>
              <span className="text-xs text-code-ink/70">Sample output — aapki machine pe IDs aur versions alag honge</span>
            </>
          ) : (
            <>
              <span className="rounded-md bg-white/10 px-2 py-0.5 text-[11px] font-bold tracking-wide text-code-ink">COMMAND</span>
              <span className="text-xs text-code-ink/70">Apni machine ke terminal mein chalao</span>
            </>
          )}
          <span className="ml-auto">
            <CopyButton text={commands.join("\n")} label={commands.length > 1 ? "Copy commands" : "Copy command"} />
          </span>
        </>
      }
    >
      <pre className="overflow-x-auto whitespace-pre-wrap px-4 py-3.5 font-mono text-[13px] leading-relaxed text-code-ink">
        {lines.map((l, i) =>
          l.startsWith("$ ") ? (
            <div key={i} className="text-teal-300">
              {l}
            </div>
          ) : (
            <div key={i}>{l || " "}</div>
          ),
        )}
      </pre>
    </CodeFrame>
  );
}

/** Pehli line code; baaki "1. part → explanation" lines. */
export function CodeExplain({ code }: { code: string }) {
  const [first = "", ...rest] = code.split("\n");
  const items = rest
    .filter((l) => l.trim())
    .map((l) => {
      const m = /^\s*(\d+)\.\s*(.*?)\s*→\s*(.*)$/.exec(l);
      return m ? { n: m[1]!, part: m[2]!, text: m[3]! } : { n: "", part: "", text: l.trim() };
    });
  return (
    <CodeFrame
      header={
        <>
          <span className="text-xs font-semibold text-code-ink">Line-by-line explanation</span>
          <span className="ml-auto">
            <CopyButton text={first} />
          </span>
        </>
      }
    >
      <pre className="overflow-x-auto px-4 pt-3.5 font-mono text-[13px] text-teal-300">{first}</pre>
      <ol className="flex flex-col gap-2 px-4 pb-4 pt-3 text-sm text-code-ink">
        {items.map((it, i) => (
          <li key={i} className="flex gap-3">
            <span className="grid size-6 shrink-0 place-items-center rounded-full bg-white/10 text-xs">{it.n || i + 1}</span>
            <span>
              {it.part && <code className="mr-2 font-mono text-teal-300">{it.part}</code>}
              {it.text}
            </span>
          </li>
        ))}
      </ol>
    </CodeFrame>
  );
}

/** "Error:" / "Galti:" heading, phir "Kyun:" aur "Solution:" lines. */
export function MistakeCallout({ code }: { code: string }) {
  const lines = code.split("\n").filter((l) => l.trim());
  return (
    <div className="my-4 rounded-xl border border-danger-ink/30 bg-danger-soft p-4 text-sm leading-relaxed">
      {lines.map((l, i) => {
        const m = /^(Error|Galti|Kyun|Solution|Mistake|Why|Fix):\s*(.*)$/.exec(l);
        if (!m) return <p key={i}>{inlineCode(l)}</p>;
        const heading = m[1] === "Error" || m[1] === "Galti" || m[1] === "Mistake";
        return (
          <p key={i} className={heading ? "font-semibold text-danger-ink" : "mt-1.5"}>
            {!heading && <span className="font-semibold">{m[1]}: </span>}
            {heading && <span className="mr-1">{m[1]}:</span>}
            {inlineCode(m[2]!)}
          </p>
        );
      })}
    </div>
  );
}

/** "left → right" lines; pehli line column headings. */
export function AnalogyTable({ code }: { code: string }) {
  const rows = code
    .split("\n")
    .filter((l) => l.includes("→"))
    .map((l) => l.split("→").map((c) => c.trim()) as [string, string]);
  const [head, ...body] = rows;
  if (!head) return null;
  return (
    <div className="my-5 overflow-x-auto rounded-xl border border-line">
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr className="bg-panel-2 text-left">
            <th className="px-4 py-2.5 font-semibold">{head[0]}</th>
            <th className="px-4 py-2.5 font-semibold">{head[1]}</th>
          </tr>
        </thead>
        <tbody>
          {body.map(([a, b], i) => (
            <tr key={i} className="border-t border-line">
              <td className="px-4 py-2.5">{a}</td>
              <td className="px-4 py-2.5 font-mono text-[13px]">{b}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function VisualSteps({ code }: { code: string }) {
  const steps = code
    .split("\n")
    .map((l) => /^\s*(\d+)\.\s+(.*)$/.exec(l))
    .filter((m): m is RegExpExecArray => !!m);
  return (
    <ol className="my-5 flex flex-col gap-0 rounded-xl border border-line bg-panel p-4">
      {steps.map((m, i) => (
        <li key={i} className="flex gap-3.5">
          <div className="flex flex-col items-center">
            <span className="grid size-7 place-items-center rounded-full bg-accent text-xs font-bold text-on-accent">{m[1]}</span>
            {i < steps.length - 1 && <span className="w-px flex-1 bg-line" aria-hidden="true" />}
          </div>
          <p className="pb-4 pt-0.5 text-sm leading-relaxed">{inlineCode(m[2]!)}</p>
        </li>
      ))}
    </ol>
  );
}

/** "---" line pe split: upar bad code, neeche improved code. */
export function BeforeAfter({ code }: { code: string }) {
  const [before = "", after = ""] = code.split(/\n---+\n/);
  const pane = (title: string, body: string, tone: string) => (
    <div className="min-w-0 flex-1 basis-72 overflow-hidden rounded-xl border border-line bg-code-bg">
      <div className={`px-3 py-2 text-xs font-semibold ${tone}`}>{title}</div>
      <pre className="overflow-x-auto px-4 pb-3.5 font-mono text-[13px] leading-relaxed text-code-ink">{body}</pre>
    </div>
  );
  return (
    <div className="my-5 flex flex-wrap gap-3">
      {pane("Before — problem wala code", before, "text-red-300")}
      {pane("After — improved code", after, "text-teal-300")}
    </div>
  );
}

let mermaidReady: Promise<typeof import("mermaid").default> | null = null;

export function MermaidView({ code }: { code: string }) {
  const theme = useTheme((s) => s.theme);
  const id = useId().replace(/[^a-zA-Z0-9]/g, "");
  const [svg, setSvg] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    mermaidReady ??= import("mermaid").then((m) => m.default);
    mermaidReady
      .then(async (mermaid) => {
        // Font load hone se pehle render kiya to labels galat width se naape jaate hain (kata hua text).
        if (document.fonts?.load) {
          await Promise.all([document.fonts.load('14px "Inter Variable"'), document.fonts.load('600 14px "Inter Variable"')]).catch(() => undefined);
        }
        mermaid.initialize({
          startOnLoad: false,
          securityLevel: "strict",
          theme: theme === "dark" ? "dark" : "default",
          // Natural size: wide diagrams scroll karte hain, text chhota nahi hota.
          flowchart: { useMaxWidth: false, padding: 12 },
          // Sequence diagrams ki font settings alag hoti hain; default bahut chhote dikhte hain.
          sequence: { useMaxWidth: false, actorMargin: 24, width: 125, boxMargin: 8, actorFontSize: 14, messageFontSize: 14, noteFontSize: 14, wrap: true },
          state: { useMaxWidth: false },
          // Page wala hi font: Mermaid label ki width isi font se naapta hai, alag font = kata hua text.
          fontFamily: "Inter Variable, Inter, ui-sans-serif, system-ui, sans-serif",
          themeVariables: { fontSize: "14px", fontFamily: "Inter Variable, Inter, ui-sans-serif, system-ui, sans-serif" },
        });
        const out = await mermaid.render(`mmd-${id}-${theme}`, code);
        if (!cancelled) setSvg(out.svg);
      })
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
    };
  }, [code, id, theme]);

  if (failed) return <CodeBlock lang="mermaid" code={code} />;
  return <DiagramFrame svg={svg} />;
}

/** Diagram ki natural width (viewBox se). */
function naturalWidth(svgHtml: string): number {
  const m = /viewBox="[\d.\-]+\s+[\d.\-]+\s+([\d.]+)/.exec(svgHtml);
  return m ? Number(m[1]) : 0;
}

/** Itne se zyada chhota kiya to text padhne layak nahi rehta; tab scroll + fullscreen. */
const MIN_FIT_SCALE = 0.6;

function DiagramFrame({ svg }: { svg: string | null }) {
  const ref = useRef<HTMLElement>(null);
  const [boxWidth, setBoxWidth] = useState(0);
  const [mode, setMode] = useState<"auto" | "fit" | "full">("auto");
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(([entry]) => {
      if (entry) setBoxWidth(entry.contentRect.width);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (!expanded) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setExpanded(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [expanded]);

  const nat = svg ? naturalWidth(svg) : 0;
  const overflows = nat > 0 && boxWidth > 0 && nat > boxWidth + 1;
  const scale = overflows ? boxWidth / nat : 1;
  const fit = overflows && (mode === "fit" || (mode === "auto" && scale >= MIN_FIT_SCALE));

  return (
    <figure ref={ref} className="relative my-5 overflow-x-auto rounded-xl border border-line bg-panel p-4">
      {svg ? (
        <>
          {overflows && (
            <div className="sticky left-0 mb-2 flex flex-wrap items-center justify-end gap-2 text-xs">
              {!fit && <span className="mr-auto text-muted">Diagram wide hai — side scroll karo ya bada karke dekho</span>}
              <button
                type="button"
                className="rounded-md border border-line px-2 py-1 text-muted hover:text-ink"
                onClick={() => setMode(fit ? "full" : "fit")}
              >
                {fit ? "100% size" : "Fit to width"}
              </button>
              <button
                type="button"
                className="rounded-md border border-line px-2 py-1 text-muted hover:text-ink"
                onClick={() => setExpanded(true)}
              >
                Fullscreen
              </button>
            </div>
          )}
          {/* Mermaid "strict" securityLevel output ko sanitize karta hai; content bhi hamare apne repo se aata hai. */}
          <div
            className={fit ? "flex justify-center [&_svg]:h-auto [&_svg]:max-w-full" : "flex min-w-fit justify-center"}
            dangerouslySetInnerHTML={{ __html: svg }}
          />
          {expanded && (
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Diagram fullscreen"
              className="fixed inset-0 z-50 flex flex-col bg-black/70 p-4"
              onClick={() => setExpanded(false)}
            >
              <div className="mb-2 flex justify-end">
                <button type="button" className="rounded-md bg-panel px-3 py-1.5 text-sm text-ink" onClick={() => setExpanded(false)}>
                  Band karo (Esc)
                </button>
              </div>
              <div className="flex-1 overflow-auto rounded-xl bg-panel p-6" onClick={(e) => e.stopPropagation()}>
                {/* Screen badi hai, isliye yahan fit-to-width; text phir bhi article se bada dikhta hai. */}
                <div className="flex justify-center [&_svg]:h-auto [&_svg]:max-w-full" dangerouslySetInnerHTML={{ __html: svg }} />
              </div>
            </div>
          )}
        </>
      ) : (
        <p className="text-sm text-muted" role="status">
          Diagram ban raha hai…
        </p>
      )}
    </figure>
  );
}
