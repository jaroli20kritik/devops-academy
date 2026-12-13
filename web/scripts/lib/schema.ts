import { z } from "zod";

/** Har lesson mein yahi 18 sections, isi order mein, hone chahiye. */
export const SECTION_TITLES = [
  "What is it?",
  "Why do we need it?",
  "What problem does it solve?",
  "Simple Hinglish explanation",
  "Normal-life example",
  "Software development example",
  "Architecture diagram",
  "Step-by-step working process",
  "Installation and configuration",
  "Practical commands and code",
  "Expected output",
  "Common errors and solutions",
  "Industry-level usage",
  "Best practices",
  "Beginner interview questions",
  "Advanced interview questions",
  "Hands-on assignment",
  "Revision notes",
] as const;

export const DIFFICULTIES = ["beginner", "intermediate", "advanced"] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];

const slug = z
  .string()
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "slug sirf lowercase letters, digits aur hyphen ho sakta hai");

const isoDate = z
  .union([z.string(), z.date()])
  .transform((v) => (v instanceof Date ? v.toISOString().slice(0, 10) : v))
  .pipe(z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "date YYYY-MM-DD format mein chahiye"));

export const moduleSchema = z.object({
  slug,
  title: z.string().min(3),
  level: z.number().int().min(1).max(7),
  order: z.number().int().min(1),
  summary: z.string().min(10),
  prerequisites: z.array(slug),
});
export type ModuleMeta = z.infer<typeof moduleSchema>;

export const chapterSchema = z.object({
  slug,
  title: z.string().min(3),
  order: z.number().int().min(1),
  summary: z.string().min(10),
});
export type ChapterMeta = z.infer<typeof chapterSchema>;

export const lessonFrontMatterSchema = z.object({
  slug,
  title: z.string().min(3),
  module: slug,
  difficulty: z.enum(DIFFICULTIES),
  order: z.number().int().min(1),
  estimatedMinutes: z.number().int().min(5).max(180),
  prerequisites: z.array(slug).default([]),
  projectStep: z.number().int().min(1).max(16).nullable().default(null),
  officialDocs: z.array(z.url()).min(1, "kam se kam ek official documentation link chahiye"),
  lastVerified: isoDate,
});
export type LessonFrontMatter = z.infer<typeof lessonFrontMatterSchema>;

export const quizSchema = z.object({
  questions: z
    .array(
      z.object({
        id: slug,
        difficulty: z.enum(DIFFICULTIES),
        question: z.string().min(10),
        options: z.array(z.string().min(1)).length(4, "har question ke exactly 4 options chahiye"),
        correctIndex: z.number().int().min(0).max(3),
        explanation: z.string().min(20, "explanation detail mein likho (kam se kam 20 characters)"),
      }),
    )
    .min(3, "har chapter ke quiz mein kam se kam 3 questions chahiye"),
});
export type Quiz = z.infer<typeof quizSchema>;

/* ---------- Phase 4: terminal, glossary, interview ---------- */

export const TERMINAL_MODES = ["git", "docker", "kubectl", "linux"] as const;
export type TerminalMode = (typeof TERMINAL_MODES)[number];

const lessonRef = z
  .string()
  .regex(/^[a-z0-9-]+\/[a-z0-9-]+\/[a-z0-9-]+$/, "lesson reference module/chapter/lesson format mein chahiye");

const flag = z.string().regex(/^[a-z][a-z0-9-]*$/, "state flag lowercase hona chahiye");

export const terminalCommandSchema = z.object({
  id: slug,
  /** Regex jo poore (trimmed, single-spaced) command se match hota hai; ^…$ engine khud lagata hai. */
  match: z.string().min(1),
  example: z.string().min(1),
  output: z.string(),
  explanation: z.string().min(20),
  errors: z.array(z.object({ problem: z.string().min(5), fix: z.string().min(10) })).default([]),
  lesson: lessonRef.optional(),
  requires: z.array(flag).default([]),
  /** Ye flags set hon to ye variant skip (agla variant try hota hai). */
  unless: z.array(flag).default([]),
  /** Koi variant match na ho to pehle "missing" wala output (asli tool ka error). */
  missing: z.object({ output: z.string(), explanation: z.string().min(10) }).optional(),
  sets: z.array(flag).default([]),
  clears: z.array(flag).default([]),
});
export type TerminalCommand = z.infer<typeof terminalCommandSchema>;

export const terminalSetSchema = z.object({
  mode: z.enum(TERMINAL_MODES),
  title: z.string().min(3),
  intro: z.string().min(20),
  prompt: z.string().min(1),
  initialState: z.array(flag).default([]),
  /** Output mein {naam} placeholders; pehla option jiska `when` flag set ho (ya bina when wala) use hota hai. */
  vars: z.record(z.string(), z.array(z.object({ when: flag.optional(), value: z.string() })).min(1)).default({}),
  commands: z.array(terminalCommandSchema).min(10, "har mode mein kam se kam 10 commands chahiye"),
  challenges: z
    .array(
      z.object({
        id: slug,
        title: z.string().min(3),
        goal: z.string().min(10),
        steps: z.array(z.object({ task: z.string().min(5), expect: slug, hint: z.string().min(3) })).min(2),
      }),
    )
    .min(1),
});
export type TerminalSet = z.infer<typeof terminalSetSchema>;

export const glossarySchema = z.object({
  terms: z
    .array(
      z.object({
        term: z.string().min(1),
        aka: z.array(z.string()).default([]),
        definition: z.string().min(30),
        example: z.string().optional(),
        modules: z.array(slug).min(1),
        lesson: lessonRef.optional(),
      }),
    )
    .min(20),
});
export type Glossary = z.infer<typeof glossarySchema>;

export const INTERVIEW_LEVELS = ["basic", "intermediate", "scenario"] as const;

export const interviewSchema = z.object({
  module: slug,
  questions: z
    .array(
      z.object({
        id: slug,
        level: z.enum(INTERVIEW_LEVELS),
        question: z.string().min(10),
        answer: z.string().min(60, "answer detail mein likho (kam se kam 60 characters)"),
        followUp: z.string().optional(),
        lesson: lessonRef.optional(),
      }),
    )
    .min(5),
});
export type InterviewSet = z.infer<typeof interviewSchema>;

export const PLAYGROUND_LANGUAGES = ["csharp", "yaml", "dockerfile", "shell", "bicep", "hcl", "json"] as const;

export const playgroundSchema = z.object({
  examples: z
    .array(
      z.object({
        id: slug,
        title: z.string().min(3),
        module: slug,
        language: z.enum(PLAYGROUND_LANGUAGES),
        fileName: z.string().min(1),
        summary: z.string().min(20),
        code: z.string().min(10),
        lesson: lessonRef.optional(),
        explanations: z.array(z.object({ lines: z.string().regex(/^\d+(-\d+)?$/, "lines '3' ya '3-7' format mein"), text: z.string().min(10) })).min(2),
        /** recorded = asli run ka output (academy workspace); expected = likha hua, run nahi hua. */
        output: z.object({ kind: z.enum(["recorded", "expected"]), text: z.string(), note: z.string().min(10) }).optional(),
        /** Kis tool se check hua (ya saaf likho ki check nahi hua). */
        checkedWith: z.string().min(10),
        exercises: z.array(z.object({ task: z.string().min(10), hint: z.string().min(5), solution: z.string().min(5) })).min(1),
      }),
    )
    .min(5),
});
export type Playground = z.infer<typeof playgroundSchema>;
