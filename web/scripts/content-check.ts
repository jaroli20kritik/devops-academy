import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { loadContent } from "./lib/load-content.js";
import { loadExtras } from "./lib/load-extras.js";

const contentRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../../content");
const loaded = loadContent(contentRoot);
const { modules, lessonCount } = loaded;
const extras = loadExtras(contentRoot, modules);
const issues = [...loaded.issues, ...extras.issues];

const errors = issues.filter((i) => i.level === "error");
const warnings = issues.filter((i) => i.level === "warning");

for (const i of issues) {
  const tag = i.level === "error" ? "ERROR  " : "WARNING";
  console.log(`${tag} ${i.file}: ${i.message}`);
}

const chapters = modules.reduce((n, m) => n + m.chapters.length, 0);
console.log(
  `\nChecked ${modules.length} modules, ${chapters} chapters, ${lessonCount} lessons, ${extras.terminal.length} terminal modes, ` +
    `${extras.glossary?.terms.length ?? 0} glossary terms, ${extras.interview.reduce((n, s) => n + s.questions.length, 0)} interview questions — ` +
    `${errors.length} errors, ${warnings.length} warnings`,
);

process.exit(errors.length > 0 ? 1 : 0);
