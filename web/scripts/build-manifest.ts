import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import matter from "gray-matter";
import MiniSearch from "minisearch";
import { loadContent } from "./lib/load-content.js";
import { loadExtras } from "./lib/load-extras.js";
import { splitSections } from "./lib/lesson-rules.js";
import { SEARCH_OPTIONS, type SearchDoc } from "../src/lib/search-options.js";

const here = dirname(fileURLToPath(import.meta.url));
const contentRoot = resolve(here, "../../content");
const outDir = resolve(here, "../public/generated");

const { modules, issues: contentIssues } = loadContent(contentRoot);
const extras = loadExtras(contentRoot, modules);
const errors = [...contentIssues, ...extras.issues].filter((i) => i.level === "error");
if (errors.length > 0) {
  console.error(`Manifest nahi bana: ${errors.length} content errors. Pehle "npm run content:check" chalao.`);
  process.exit(1);
}

rmSync(outDir, { recursive: true, force: true });
mkdirSync(outDir, { recursive: true });

const searchDocs: SearchDoc[] = [];

/** Har lesson ke section 17 (Hands-on assignment) ke `- [ ]` items — Assignments page inhi se banta hai. */
type AssignmentLesson = { key: string; url: string; module: string; moduleTitle: string; chapterTitle: string; lessonTitle: string; difficulty: string; items: string[] };
const assignments: AssignmentLesson[] = [];

/**
 * Manifest frontend (navigation, dashboard counts) aur API (DB sync) dono use karte hain.
 * Quiz ke correct answers manifest mein nahi jaate — wo API server-side check karti hai.
 */
const manifest = {
  schemaVersion: 1,
  modules: modules.map((m) => ({
    slug: m.slug,
    title: m.title,
    level: m.level,
    order: m.order,
    summary: m.summary,
    prerequisites: m.prerequisites,
    chapters: m.chapters.map((c) => ({
      slug: c.slug,
      title: c.title,
      difficulty: c.difficulty,
      order: c.order,
      summary: c.summary,
      quizQuestionCount: c.quiz?.questions.length ?? 0,
      lessons: c.lessons.map((l) => {
        const raw = readFileSync(resolve(contentRoot, l.path), "utf8");
        const body = matter(raw).content.trimStart();
        // Browser sirf body padhta hai; front-matter manifest mein already hai.
        const outFile = resolve(outDir, "content", l.path);
        mkdirSync(dirname(outFile), { recursive: true });
        writeFileSync(outFile, body);

        const url = `/modules/${m.slug}/${c.slug}/${l.slug}`;
        const sections = splitSections(body).sections;
        const s17 = sections.find((s) => s.number === 17);
        const items = (s17?.prose ?? "")
          .split("\n")
          .map((line) => /^\s*[-*] \[[ xX]\]\s+(.+?)\s*$/.exec(line)?.[1])
          .filter((x): x is string => !!x);
        if (items.length) {
          assignments.push({ key: `${m.slug}/${c.slug}/${l.slug}`, url, module: m.slug, moduleTitle: m.title, chapterTitle: c.title, lessonTitle: l.title, difficulty: c.difficulty, items });
        }
        for (const s of sections) {
          const code = s.codeBlocks.filter((b) => b.lang !== "mermaid").map((b) => b.content).join("\n");
          searchDocs.push({
            id: `${m.slug}/${c.slug}/${l.slug}#${s.number}`,
            title: l.title,
            section: `${s.number}. ${s.title}`,
            text: `${s.prose}\n${code}`,
            url: `${url}#section-${s.number}`,
            module: m.title,
          });
        }
        return {
          slug: l.slug,
          title: l.title,
          order: l.order,
          estimatedMinutes: l.estimatedMinutes,
          prerequisites: l.prerequisites,
          projectStep: l.projectStep,
          officialDocs: l.officialDocs,
          contentPath: l.path,
          words: l.words,
          lastVerified: l.lastVerified,
        };
      }),
    })),
  })),
};

writeFileSync(resolve(outDir, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n");

/**
 * Quiz files alag-alag, sirf quiz page kholne par load hote hain (manifest mein answers nahi).
 * Guest mode aur static hosting mein scoring browser mein hoti hai, isliye in files mein
 * correctIndex hai. Logged-in server-side scoring (POST /quizzes/attempts) API ka kaam hai.
 */
const writeJson = (rel: string, data: unknown) => {
  const file = resolve(outDir, rel);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify(data));
};

// Phase 4 reference data: zod-parsed (defaults bhare hue) JSON.
for (const set of extras.terminal) writeJson(`terminal/${set.mode}.json`, set);
writeJson("glossary.json", extras.glossary);
writeJson("interview.json", { sets: extras.interview });
writeJson("assignments.json", { lessons: assignments });
writeJson("playground.json", extras.playground);

for (const t of extras.glossary?.terms ?? []) {
  searchDocs.push({
    id: `glossary/${t.term}`,
    title: t.term,
    section: "Glossary",
    text: `${t.aka.join(" ")}\n${t.definition}\n${t.example ?? ""}`,
    url: `/glossary#${encodeURIComponent(t.term)}`,
    module: "Glossary",
  });
}

let quizFiles = 0;
for (const m of modules) {
  for (const c of m.chapters) {
    if (!c.quiz) continue;
    const file = resolve(outDir, "quizzes", m.slug, `${c.slug}.json`);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, JSON.stringify({ module: m.slug, chapter: c.slug, questions: c.quiz.questions }));
    quizFiles++;
  }
}

const search = new MiniSearch<SearchDoc>({ ...SEARCH_OPTIONS, fields: [...SEARCH_OPTIONS.fields], storeFields: [...SEARCH_OPTIONS.storeFields] });
search.addAll(searchDocs);
writeFileSync(resolve(outDir, "search-index.json"), JSON.stringify(search));

const lessons = manifest.modules.flatMap((m) => m.chapters.flatMap((c) => c.lessons)).length;
console.log(`Content build: ${manifest.modules.length} modules, ${lessons} lessons, ${quizFiles} quizzes, ${extras.terminal.length} terminal modes, ${extras.glossary?.terms.length ?? 0} glossary terms, ${extras.interview.reduce((n, x) => n + x.questions.length, 0)} interview questions, ${assignments.reduce((n, a) => n + a.items.length, 0)} assignment tasks, ${searchDocs.length} search entries → ${outDir}`);
