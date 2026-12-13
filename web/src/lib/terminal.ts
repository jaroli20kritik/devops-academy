/**
 * Simulated terminal engine. Kuch bhi asli machine pe run nahi hota — har output
 * content/terminal/commands/<mode>.json se aata hai. Engine sirf ek chhota state
 * (flags jaise "repo", "staged") yaad rakhta hai taaki commands ka order matter kare.
 */

export type TerminalModeName = "git" | "docker" | "kubectl" | "linux";

export type TermCommand = {
  id: string;
  match: string;
  example: string;
  output: string;
  explanation: string;
  errors: { problem: string; fix: string }[];
  lesson?: string;
  requires: string[];
  unless: string[];
  missing?: { output: string; explanation: string };
  sets: string[];
  clears: string[];
};

export type TermSet = {
  mode: TerminalModeName;
  title: string;
  intro: string;
  prompt: string;
  initialState: string[];
  vars: Record<string, { when?: string; value: string }[]>;
  commands: TermCommand[];
  challenges: { id: string; title: string; goal: string; steps: { task: string; expect: string; hint: string }[] }[];
};

type RawCommand = Partial<TermCommand> & Pick<TermCommand, "id" | "match" | "example" | "output" | "explanation">;
type RawSet = Omit<TermSet, "commands" | "initialState" | "vars"> & { commands: RawCommand[]; initialState?: string[]; vars?: TermSet["vars"] };

/** JSON file mein optional fields (requires, unless, …) chhode ja sakte hain; yahan defaults bharte hain. */
export function prepareSet(raw: RawSet): TermSet {
  return {
    ...raw,
    initialState: raw.initialState ?? [],
    vars: raw.vars ?? {},
    commands: raw.commands.map((c) => ({ errors: [], requires: [], unless: [], sets: [], clears: [], ...c })),
  };
}

export type RunResult =
  | { kind: "empty"; state: string[] }
  | { kind: "clear"; state: string[] }
  | { kind: "help"; output: string; state: string[] }
  | { kind: "unknown"; output: string; state: string[] }
  | {
      kind: "command";
      /** Jo command/variant chala; state galat ho to `missing` output ke saath bhi yahi id. */
      commandId: string;
      /** false = state poora nahi tha, asli tool ka error dikhaya. */
      ok: boolean;
      output: string;
      explanation: string;
      errors: { problem: string; fix: string }[];
      lesson?: string;
      state: string[];
    };

const MODE_OF_WORD: Record<string, TerminalModeName> = { git: "git", docker: "docker", kubectl: "kubectl", helm: "kubectl" };

export const normalize = (s: string) => s.trim().replace(/\s+/g, " ");

const regexCache = new Map<string, RegExp>();
function re(match: string) {
  let r = regexCache.get(match);
  if (!r) {
    r = new RegExp(`^(?:${match})$`);
    regexCache.set(match, r);
  }
  return r;
}

function fill(text: string, groups: string[], set: TermSet, state: Set<string>) {
  return text
    .replace(/\$(\d)/g, (_, n: string) => groups[Number(n)] ?? "")
    .replace(/\{([a-z]+)\}/g, (whole, name: string) => {
      const options = set.vars[name];
      if (!options) return whole;
      return (options.find((o) => !o.when || state.has(o.when)) ?? options[options.length - 1]!).value;
    });
}

export function helpText(set: TermSet) {
  const seen = new Set<string>();
  const lines = set.commands
    .filter((c) => (seen.has(c.match) ? false : (seen.add(c.match), true)))
    .map((c) => `  ${c.example}`);
  return `SIMULATED ${set.title} terminal — ye commands try karo:\n${lines.join("\n")}\n\nBuilt-in: help, clear, history (↑/↓ pichle commands)`;
}

export function runCommand(set: TermSet, stateIn: readonly string[], raw: string): RunResult {
  const input = normalize(raw);
  const state = new Set(stateIn);
  if (!input) return { kind: "empty", state: [...state] };
  if (input === "clear" || input === "cls") return { kind: "clear", state: [...state] };
  if (input === "help" || input === "--help") return { kind: "help", output: helpText(set), state: [...state] };

  const matches: { c: TermCommand; groups: string[] }[] = [];
  for (const c of set.commands) {
    const m = re(c.match).exec(input);
    if (m) matches.push({ c, groups: [...m] });
  }

  if (matches.length === 0) {
    const word = input.split(" ")[0]!;
    const otherMode = MODE_OF_WORD[word];
    if (otherMode && otherMode !== set.mode) {
      return { kind: "unknown", output: `\`${word}\` commands ke liye upar se "${otherMode}" mode chuno.`, state: [...state] };
    }
    const seen = new Set<string>();
    const similar = set.commands
      .filter((c) => c.example.split(" ")[0] === word && c.example.split(" ")[1] === input.split(" ")[1])
      .concat(set.commands.filter((c) => c.example.split(" ")[0] === word))
      .filter((c) => (seen.has(c.example) ? false : (seen.add(c.example), true)))
      .slice(0, 4)
      .map((c) => `  ${c.example}`);
    const hint = similar.length ? `\nIs simulator mein milte-julte commands:\n${similar.join("\n")}` : "\n`help` likho — saare supported commands dikhenge.";
    return { kind: "unknown", output: `Ye command simulator mein nahi hai: ${input}${hint}`, state: [...state] };
  }

  const hit = matches.find(({ c }) => c.requires.every((f) => state.has(f)) && !c.unless.some((f) => state.has(f)));
  if (hit) {
    for (const f of hit.c.clears) state.delete(f);
    for (const f of hit.c.sets) state.add(f);
    return {
      kind: "command",
      commandId: hit.c.id,
      ok: true,
      output: fill(hit.c.output, hit.groups, set, state),
      explanation: hit.c.explanation,
      errors: hit.c.errors,
      lesson: hit.c.lesson,
      state: [...state],
    };
  }

  const withMissing = matches.find(({ c }) => c.missing) ?? matches[0]!;
  const missing = withMissing.c.missing ?? {
    output: "Is state mein ye command abhi nahi chalega.",
    explanation: "Pehle wale steps karo — challenge panel mein hints hain.",
  };
  return {
    kind: "command",
    commandId: withMissing.c.id,
    ok: false,
    output: fill(missing.output, withMissing.groups, set, state),
    explanation: missing.explanation,
    errors: withMissing.c.errors,
    lesson: withMissing.c.lesson,
    state: [...state],
  };
}

/**
 * Challenges ko hints ke order mein replay karta hai (state agle challenge mein carry hota hai).
 * Content check isi se pakka karta hai ki har challenge sach mein poora ho sakta hai.
 */
export function replayChallenges(set: TermSet): { challenge: string; step: number; expected: string; got: string }[] {
  const problems: { challenge: string; step: number; expected: string; got: string }[] = [];
  let state = [...set.initialState];
  for (const ch of set.challenges) {
    ch.steps.forEach((st, i) => {
      const r = runCommand(set, state, st.hint);
      state = r.state;
      const got = r.kind === "command" ? (r.ok ? r.commandId : `${r.commandId} (missing state)`) : r.kind;
      if (got !== st.expect) problems.push({ challenge: ch.id, step: i + 1, expected: st.expect, got });
    });
  }
  return problems;
}
