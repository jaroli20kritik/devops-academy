import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import matter from "gray-matter";
import type { z } from "zod";
import {
  DIFFICULTIES,
  chapterSchema,
  lessonFrontMatterSchema,
  moduleSchema,
  quizSchema,
  type ChapterMeta,
  type Difficulty,
  type LessonFrontMatter,
  type ModuleMeta,
  type Quiz,
} from "./schema.js";
import { checkLessonBody, type Issue } from "./lesson-rules.js";

export type FileIssue = Issue & { file: string };

export type LoadedLesson = LessonFrontMatter & { path: string; words: number };
export type LoadedChapter = ChapterMeta & {
  difficulty: Difficulty;
  path: string;
  lessons: LoadedLesson[];
  quiz: Quiz | null;
};
export type LoadedModule = ModuleMeta & { chapters: LoadedChapter[] };

export type ContentResult = { modules: LoadedModule[]; issues: FileIssue[]; lessonCount: number };

const dirs = (p: string) =>
  readdirSync(p).filter((n) => !n.startsWith(".") && statSync(join(p, n)).isDirectory()).sort();

export function readJson<S extends z.ZodType>(file: string, schema: S, root: string, issues: FileIssue[]): z.infer<S> | null {
  const rel = relative(root, file);
  if (!existsSync(file)) {
    issues.push({ level: "error", file: rel, message: "File missing hai" });
    return null;
  }
  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(file, "utf8"));
  } catch (e) {
    issues.push({ level: "error", file: rel, message: `Invalid JSON: ${(e as Error).message}` });
    return null;
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    for (const iss of parsed.error.issues) {
      issues.push({ level: "error", file: rel, message: `${iss.path.join(".") || "(root)"}: ${iss.message}` });
    }
    return null;
  }
  return parsed.data;
}

/** `content/` folder padhta hai aur har rule check karta hai. */
export function loadContent(contentRoot: string): ContentResult {
  const issues: FileIssue[] = [];
  const modules: LoadedModule[] = [];
  const modulesRoot = join(contentRoot, "modules");
  const seenQuizIds = new Map<string, string>();
  let lessonCount = 0;

  for (const modDir of dirs(modulesRoot)) {
    const modPath = join(modulesRoot, modDir);
    const meta = readJson(join(modPath, "module.json"), moduleSchema, contentRoot, issues);
    if (!meta) continue;
    if (meta.slug !== modDir) {
      issues.push({ level: "error", file: relative(contentRoot, modPath), message: `module.json slug "${meta.slug}" folder name "${modDir}" se match nahi karta` });
    }
    const mod: LoadedModule = { ...meta, chapters: [] };

    for (const diffDir of dirs(modPath)) {
      if (!(DIFFICULTIES as readonly string[]).includes(diffDir)) {
        issues.push({ level: "error", file: relative(contentRoot, join(modPath, diffDir)), message: `Folder name beginner / intermediate / advanced mein se hona chahiye` });
        continue;
      }
      const difficulty = diffDir as Difficulty;

      for (const chapDir of dirs(join(modPath, diffDir))) {
        const chapPath = join(modPath, diffDir, chapDir);
        const chapRel = relative(contentRoot, chapPath);
        const chapMeta = readJson(join(chapPath, "chapter.json"), chapterSchema, contentRoot, issues);
        if (!chapMeta) continue;
        const quiz = readJson(join(chapPath, "quiz.json"), quizSchema, contentRoot, issues);
        if (quiz) {
          for (const q of quiz.questions) {
            const prev = seenQuizIds.get(q.id);
            if (prev) issues.push({ level: "error", file: `${chapRel}/quiz.json`, message: `Question id "${q.id}" duplicate hai (pehle ${prev} mein)` });
            else seenQuizIds.set(q.id, `${chapRel}/quiz.json`);
          }
          for (const d of DIFFICULTIES) {
            if (!quiz.questions.some((q) => q.difficulty === d)) {
              issues.push({ level: "warning", file: `${chapRel}/quiz.json`, message: `"${d}" level ka koi question nahi hai` });
            }
          }
        }

        const chapter: LoadedChapter = { ...chapMeta, difficulty, path: chapRel, lessons: [], quiz };
        const files = readdirSync(chapPath).filter((f) => f.endsWith(".md")).sort();
        if (files.length === 0) {
          issues.push({ level: "error", file: chapRel, message: "Chapter mein koi lesson (.md) nahi hai" });
        }

        for (const f of files) {
          const filePath = join(chapPath, f);
          const rel = relative(contentRoot, filePath);
          const parsed = matter(readFileSync(filePath, "utf8"));
          const fm = lessonFrontMatterSchema.safeParse(parsed.data);
          if (!fm.success) {
            for (const iss of fm.error.issues) {
              issues.push({ level: "error", file: rel, message: `front-matter ${iss.path.join(".")}: ${iss.message}` });
            }
            continue;
          }
          if (fm.data.module !== mod.slug) {
            issues.push({ level: "error", file: rel, message: `front-matter module "${fm.data.module}" folder "${mod.slug}" se match nahi karta` });
          }
          if (fm.data.difficulty !== difficulty) {
            issues.push({ level: "error", file: rel, message: `front-matter difficulty "${fm.data.difficulty}" folder "${difficulty}" se match nahi karta` });
          }
          const body = checkLessonBody(parsed.content);
          for (const i of body.issues) issues.push({ ...i, file: rel });
          chapter.lessons.push({ ...fm.data, path: rel, words: body.words });
          lessonCount++;
        }
        chapter.lessons.sort((a, b) => a.order - b.order);
        const slugs = new Set<string>();
        for (const l of chapter.lessons) {
          if (slugs.has(l.slug)) issues.push({ level: "error", file: l.path, message: `Lesson slug "${l.slug}" is chapter mein duplicate hai` });
          slugs.add(l.slug);
        }
        mod.chapters.push(chapter);
      }
    }

    if (mod.chapters.length === 0) {
      issues.push({ level: "warning", file: relative(contentRoot, modPath), message: "Abhi is module mein koi chapter nahi hai" });
    }
    const order = { beginner: 0, intermediate: 1, advanced: 2 } as const;
    mod.chapters.sort((a, b) => order[a.difficulty] - order[b.difficulty] || a.order - b.order);
    modules.push(mod);
  }

  const known = new Set(modules.map((m) => m.slug));
  for (const m of modules) {
    for (const p of m.prerequisites) {
      if (!known.has(p)) issues.push({ level: "error", file: `modules/${m.slug}/module.json`, message: `Prerequisite module "${p}" exist nahi karta` });
    }
  }

  modules.sort((a, b) => a.level - b.level || a.order - b.order);
  return { modules, issues, lessonCount };
}
