import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { readJson, type FileIssue, type LoadedModule } from "./load-content.js";
import { prepareSet, replayChallenges } from "../../src/lib/terminal.js";
import {
  TERMINAL_MODES,
  glossarySchema,
  interviewSchema,
  playgroundSchema,
  type Playground,
  terminalSetSchema,
  type Glossary,
  type InterviewSet,
  type TerminalSet,
} from "./schema.js";

export type Extras = { terminal: TerminalSet[]; glossary: Glossary | null; interview: InterviewSet[]; playground: Playground | null; issues: FileIssue[] };

/** Command ko engine jaisa normalize karo: trim + multiple spaces → ek space. */
export const normalizeCommand = (s: string) => s.trim().replace(/\s+/g, " ");

/** Terminal command sets, glossary aur interview files padho + cross-references check karo. */
export function loadExtras(contentRoot: string, modules: LoadedModule[]): Extras {
  const issues: FileIssue[] = [];
  const lessonKeys = new Set(modules.flatMap((m) => m.chapters.flatMap((c) => c.lessons.map((l) => `${m.slug}/${c.slug}/${l.slug}`))));
  const moduleSlugs = new Set(modules.map((m) => m.slug));
  const checkLesson = (file: string, where: string, ref: string | undefined) => {
    if (ref && !lessonKeys.has(ref)) issues.push({ level: "error", file, message: `${where}: lesson "${ref}" exist nahi karta` });
  };

  const terminal: TerminalSet[] = [];
  for (const mode of TERMINAL_MODES) {
    const rel = `terminal/commands/${mode}.json`;
    const set = readJson(join(contentRoot, rel), terminalSetSchema, contentRoot, issues);
    if (!set) continue;
    if (set.mode !== mode) issues.push({ level: "error", file: rel, message: `mode "${set.mode}" file name se match nahi karta` });
    const ids = new Set<string>();
    const compiled: { id: string; match: string; re: RegExp }[] = [];
    for (const c of set.commands) {
      if (ids.has(c.id)) issues.push({ level: "error", file: rel, message: `command id "${c.id}" duplicate hai` });
      ids.add(c.id);
      checkLesson(rel, `command ${c.id}`, c.lesson);
      try {
        compiled.push({ id: c.id, match: c.match, re: new RegExp(`^(?:${c.match})$`) });
      } catch (e) {
        issues.push({ level: "error", file: rel, message: `command ${c.id}: regex invalid — ${(e as Error).message}` });
      }
    }
    // Har example pehle apne hi command (ya same pattern wale state-variant) se match hona chahiye.
    for (const c of set.commands) {
      const first = compiled.find((x) => x.re.test(normalizeCommand(c.example)));
      if (!first) issues.push({ level: "error", file: rel, message: `command ${c.id}: example "${c.example}" apne regex se match nahi karta` });
      else if (first.id !== c.id && first.match !== c.match)
        issues.push({ level: "error", file: rel, message: `command ${c.id}: example pehle "${first.id}" se match ho jata hai — order badlo` });
    }
    // Variant groups mein kam se kam ek "missing" output, taaki galat state pe asli error dikhe.
    const groups = new Map<string, typeof set.commands>();
    for (const c of set.commands) groups.set(c.match, [...(groups.get(c.match) ?? []), c]);
    for (const [match, list] of groups) {
      if (list.every((c) => c.requires.length > 0) && !list.some((c) => c.missing))
        issues.push({ level: "error", file: rel, message: `command ${list[0]!.id} (${match}): har variant ko state chahiye, lekin "missing" output kisi mein nahi` });
    }
    // {var} placeholders ka definition hona chahiye.
    for (const c of set.commands) {
      for (const m of [c.output, c.missing?.output ?? ""].join("\n").matchAll(/\{([a-z]+)\}/g)) {
        if (!set.vars[m[1]!]) issues.push({ level: "error", file: rel, message: `command ${c.id}: placeholder {${m[1]}} ka "vars" mein definition nahi` });
      }
    }
    for (const ch of set.challenges) {
      for (const st of ch.steps) {
        if (!ids.has(st.expect)) issues.push({ level: "error", file: rel, message: `challenge ${ch.id}: command "${st.expect}" exist nahi karta` });
      }
    }
    if (!issues.some((i) => i.level === "error" && i.file === rel)) {
      for (const p of replayChallenges(prepareSet(set))) {
        issues.push({ level: "error", file: rel, message: `challenge ${p.challenge} step ${p.step}: hint chalane pe "${p.got}" mila, expected "${p.expected}"` });
      }
    }
    terminal.push(set);
  }

  const glossary = readJson(join(contentRoot, "glossary.json"), glossarySchema, contentRoot, issues);
  if (glossary) {
    const seen = new Set<string>();
    for (const t of glossary.terms) {
      const k = t.term.toLowerCase();
      if (seen.has(k)) issues.push({ level: "error", file: "glossary.json", message: `term "${t.term}" duplicate hai` });
      seen.add(k);
      checkLesson("glossary.json", `term ${t.term}`, t.lesson);
      for (const m of t.modules) if (!moduleSlugs.has(m)) issues.push({ level: "error", file: "glossary.json", message: `term ${t.term}: module "${m}" exist nahi karta` });
    }
  }

  const interview: InterviewSet[] = [];
  const dir = join(contentRoot, "interview");
  const files = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith(".json")).sort() : [];
  const qids = new Set<string>();
  for (const f of files) {
    const rel = `interview/${f}`;
    const set = readJson(join(dir, f), interviewSchema, contentRoot, issues);
    if (!set) continue;
    if (`${set.module}.json` !== f) issues.push({ level: "error", file: rel, message: `module "${set.module}" file name se match nahi karta` });
    if (!moduleSlugs.has(set.module)) issues.push({ level: "error", file: rel, message: `module "${set.module}" exist nahi karta` });
    for (const q of set.questions) {
      if (qids.has(q.id)) issues.push({ level: "error", file: rel, message: `question id "${q.id}" duplicate hai` });
      qids.add(q.id);
      checkLesson(rel, `question ${q.id}`, q.lesson);
    }
    for (const lvl of ["basic", "intermediate", "scenario"] as const) {
      if (!set.questions.some((q) => q.level === lvl)) issues.push({ level: "warning", file: rel, message: `"${lvl}" level ka koi question nahi` });
    }
    interview.push(set);
  }

  const playground = readJson(join(contentRoot, "playground/examples.json"), playgroundSchema, contentRoot, issues);
  if (playground) {
    const rel = "playground/examples.json";
    const ids = new Set<string>();
    for (const ex of playground.examples) {
      if (ids.has(ex.id)) issues.push({ level: "error", file: rel, message: `example id "${ex.id}" duplicate hai` });
      ids.add(ex.id);
      if (!moduleSlugs.has(ex.module)) issues.push({ level: "error", file: rel, message: `example ${ex.id}: module "${ex.module}" exist nahi karta` });
      checkLesson(rel, `example ${ex.id}`, ex.lesson);
      const lineCount = ex.code.split("\n").length;
      for (const e of ex.explanations) {
        const [a, b = a] = e.lines.split("-").map(Number) as [number, number?];
        if (a < 1 || b! < a || b! > lineCount) issues.push({ level: "error", file: rel, message: `example ${ex.id}: lines "${e.lines}" code (${lineCount} lines) ke bahar hai` });
      }
    }
  }

  return { terminal, glossary, interview, playground, issues };
}
