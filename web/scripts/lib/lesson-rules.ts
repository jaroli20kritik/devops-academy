import { SECTION_TITLES } from "./schema.js";

export type Issue = { level: "error" | "warning"; message: string };

export type CodeBlock = { lang: string; content: string };

export type Section = {
  number: number;
  title: string;
  /** Prose text, code blocks ke bina. */
  prose: string;
  codeBlocks: CodeBlock[];
  /** Section ke andar ke `###` headings. */
  subHeadings: string[];
};

/** Lesson ke andar allowed fenced-block languages. */
export const CUSTOM_BLOCKS = [
  "mermaid",
  "terminal",
  "code-explain",
  "before-after",
  "callout-mistake",
  "analogy",
  "visual-steps",
] as const;

export const CODE_LANGUAGES = [
  "bash", "powershell", "cmd", "csharp", "cshtml", "json", "yaml", "dockerfile", "xml",
  "sql", "text", "ini", "promql", "hcl", "markdown", "http", "javascript", "typescript", "html", "nginx", "python", "bicep", "kql",
] as const;

const ALLOWED_LANGS = new Set<string>([...CUSTOM_BLOCKS, ...CODE_LANGUAGES]);

/** In blocks ke andar Hinglish explanation hoti hai, isliye inke words bhi gine jaate hain. */
export const PROSE_BLOCKS = new Set<string>(["callout-mistake", "analogy", "visual-steps", "code-explain"]);

/** Section ki explanation ke words: normal prose + explanation wale custom blocks. */
export function sectionWords(s: Section): number {
  const blockWords = s.codeBlocks
    .filter((b) => PROSE_BLOCKS.has(b.lang))
    .reduce((sum, b) => sum + countWords(b.content), 0);
  return countWords(s.prose) + blockWords;
}

export const MIN_SECTION_WORDS = 15;
export const MIN_LESSON_WORDS = 1200;

export function countWords(text: string): number {
  return text.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
}

/**
 * Markdown body ko `## ` headings pe todta hai. Code fences ke andar ke `#` lines
 * headings nahi maane jaate (jaise Dockerfile comments).
 */
export function splitSections(body: string): { sections: Section[]; preamble: string; issues: Issue[] } {
  const issues: Issue[] = [];
  const lines = body.split(/\r?\n/);
  const sections: Section[] = [];
  let preamble = "";
  let current: Section | null = null;
  let fence: { lang: string; marker: string; lines: string[]; startLine: number } | null = null;

  const addProse = (line: string) => {
    if (current) current.prose += line + "\n";
    else preamble += line + "\n";
  };

  lines.forEach((line, i) => {
    const fenceMatch = /^(```+|~~~+)\s*([\w-]*)\s*$/.exec(line);
    if (fence) {
      if (fenceMatch && fenceMatch[1] === fence.marker && fenceMatch[2] === "") {
        const block = { lang: fence.lang, content: fence.lines.join("\n") };
        if (current) current.codeBlocks.push(block);
        fence = null;
      } else {
        fence.lines.push(line);
      }
      return;
    }
    if (fenceMatch) {
      fence = { lang: fenceMatch[2] ?? "", marker: fenceMatch[1]!, lines: [], startLine: i + 1 };
      return;
    }
    const h2 = /^##\s+(.+?)\s*$/.exec(line);
    if (h2 && !line.startsWith("###")) {
      const m = /^(\d+)\.\s+(.+)$/.exec(h2[1]!);
      current = {
        number: m ? Number(m[1]) : NaN,
        title: m ? m[2]! : h2[1]!,
        prose: "",
        codeBlocks: [],
        subHeadings: [],
      };
      sections.push(current);
      return;
    }
    const h3 = /^###\s+(.+?)\s*$/.exec(line);
    if (h3 && current) {
      current.subHeadings.push(h3[1]!);
      current.prose += h3[1] + "\n";
      return;
    }
    addProse(line);
  });

  if (fence) {
    const open = fence as { startLine: number };
    issues.push({ level: "error", message: `Line ${open.startLine} pe code block khula hai par band nahi hua (closing \`\`\` missing)` });
  }
  return { sections, preamble, issues };
}

/** Ek lesson body pe saare template rules chalata hai. */
export function checkLessonBody(body: string): { issues: Issue[]; words: number; sections: Section[] } {
  const { sections, preamble, issues } = splitSections(body);

  if (countWords(preamble) > 0) {
    issues.push({ level: "warning", message: "Pehle `## 1.` heading se pehle text hai — wo kisi section mein nahi dikhega" });
  }

  if (sections.length !== SECTION_TITLES.length) {
    issues.push({
      level: "error",
      message: `${SECTION_TITLES.length} sections chahiye, mile ${sections.length}`,
    });
  }

  SECTION_TITLES.forEach((expected, idx) => {
    const n = idx + 1;
    const s = sections[idx];
    if (!s) {
      issues.push({ level: "error", message: `Section ${n} "${expected}" missing hai` });
      return;
    }
    if (s.number !== n || s.title !== expected) {
      issues.push({
        level: "error",
        message: `Section ${n} ki heading "## ${n}. ${expected}" honi chahiye, mili "## ${Number.isNaN(s.number) ? "" : s.number + ". "}${s.title}"`,
      });
    }
    const words = sectionWords(s);
    const hasCode = s.codeBlocks.length > 0;
    if (words < MIN_SECTION_WORDS && !(hasCode && words > 0)) {
      issues.push({
        level: "error",
        message: `Section ${n} "${expected}" bahut chhota hai (${words} words) — kam se kam ${MIN_SECTION_WORDS} words ki explanation chahiye`,
      });
    }
  });

  const byNumber = (n: number) => sections.find((s) => s.number === n);

  const diagram = byNumber(7);
  if (diagram && !diagram.codeBlocks.some((b) => b.lang === "mermaid")) {
    issues.push({ level: "error", message: "Section 7 mein kam se kam ek ```mermaid diagram chahiye" });
  }

  const commands = byNumber(10);
  if (commands && commands.codeBlocks.length === 0) {
    issues.push({ level: "error", message: "Section 10 mein kam se kam ek command ya code block chahiye" });
  }

  for (const n of [15, 16]) {
    const s = byNumber(n);
    if (!s) continue;
    const questions = s.subHeadings.filter((h) => /^Q\d+\./.test(h)).length;
    if (questions < 3) {
      issues.push({
        level: "error",
        message: `Section ${n} mein kam se kam 3 questions chahiye, "### Q1. ..." format mein (mile ${questions})`,
      });
    }
  }

  const assignment = byNumber(17);
  if (assignment) {
    const tasks = (assignment.prose.match(/^\s*- \[ \]/gm) ?? []).length;
    if (tasks < 2) {
      issues.push({ level: "error", message: `Section 17 mein kam se kam 2 tasks "- [ ]" checklist format mein chahiye (mile ${tasks})` });
    }
  }

  const revision = byNumber(18);
  if (revision) {
    const bullets = (revision.prose.match(/^\s*[-*] /gm) ?? []).length;
    if (bullets < 5) {
      issues.push({ level: "error", message: `Section 18 mein kam se kam 5 revision bullet points chahiye (mile ${bullets})` });
    }
  }

  for (const s of sections) {
    for (const b of s.codeBlocks) {
      if (!b.lang) {
        issues.push({ level: "warning", message: `Section ${s.number} mein ek code block ki language nahi likhi (highlighting nahi hoga)` });
      } else if (!ALLOWED_LANGS.has(b.lang)) {
        issues.push({ level: "warning", message: `Section ${s.number}: unknown block language "${b.lang}"` });
      }
      if (b.lang === "terminal" && !/^\$ /m.test(b.content)) {
        issues.push({ level: "error", message: `Section ${s.number}: terminal block mein command "$ " se shuru honi chahiye` });
      }
    }
  }

  const words = sections.reduce((sum, s) => sum + sectionWords(s), 0);
  if (words < MIN_LESSON_WORDS) {
    issues.push({
      level: "error",
      message: `Lesson ki explanation ${words} words ki hai — detailed lesson ke liye kam se kam ${MIN_LESSON_WORDS} chahiye`,
    });
  }

  return { issues, words, sections };
}
