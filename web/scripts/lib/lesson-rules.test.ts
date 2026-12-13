import { test } from "node:test";
import assert from "node:assert/strict";
import { SECTION_TITLES } from "./schema.js";
import { checkLessonBody, countWords, splitSections } from "./lesson-rules.js";

const filler = (n: number) => Array.from({ length: n }, (_, i) => `word${i}`).join(" ");

/** Ek aisa lesson body banata hai jo saare rules pass kare. */
function validBody(): string {
  return SECTION_TITLES.map((title, idx) => {
    const n = idx + 1;
    let body = filler(80);
    if (n === 7) body += "\n\n```mermaid\nflowchart LR\n  A --> B\n```";
    if (n === 10) body += "\n\n```terminal\n$ docker ps\nCONTAINER ID   IMAGE\n```";
    if (n === 15 || n === 16) body += "\n\n### Q1. One?\nAnswer.\n\n### Q2. Two?\nAnswer.\n\n### Q3. Three?\nAnswer.";
    if (n === 17) body += "\n\n- [ ] Task one\n- [ ] Task two";
    if (n === 18) body += "\n\n- a\n- b\n- c\n- d\n- e";
    return `## ${n}. ${title}\n\n${body}\n`;
  }).join("\n");
}

const errorsOf = (body: string) => checkLessonBody(body).issues.filter((i) => i.level === "error").map((i) => i.message);

test("valid lesson mein koi error nahi", () => {
  assert.deepEqual(errorsOf(validBody()), []);
});

test("missing section pakda jata hai", () => {
  const body = validBody().replace(/## 12\. Common errors and solutions[\s\S]*?(?=## 13\.)/, "");
  const errors = errorsOf(body);
  assert.ok(errors.some((e) => e.includes("18 sections chahiye, mile 17")));
});

test("galat heading title pakda jata hai", () => {
  const errors = errorsOf(validBody().replace("## 5. Normal-life example", "## 5. Real life example"));
  assert.ok(errors.some((e) => e.includes('"## 5. Normal-life example"')));
});

test("chhota section error deta hai", () => {
  const body = validBody().replace(/(## 3\. What problem does it solve\?\n\n)[^\n]+/, "$1Short text only.");
  assert.ok(errorsOf(body).some((e) => e.includes("Section 3") && e.includes("bahut chhota")));
});

test("section 7 bina mermaid ke fail", () => {
  const body = validBody().replace("```mermaid", "```text");
  assert.ok(errorsOf(body).some((e) => e.includes("mermaid")));
});

test("code fence ke andar ka ## heading nahi maana jata", () => {
  const { sections } = splitSections("## 1. What is it?\n\n```dockerfile\n## not a heading\nFROM x\n```\n");
  assert.equal(sections.length, 1);
  assert.equal(sections[0]?.codeBlocks[0]?.lang, "dockerfile");
});

test("unclosed code fence error deta hai", () => {
  const body = validBody() + "\n```bash\necho hi\n";
  assert.ok(errorsOf(body).some((e) => e.includes("band nahi hua")));
});

test("terminal block bina $ command ke fail", () => {
  const body = validBody().replace("$ docker ps", "docker ps");
  assert.ok(errorsOf(body).some((e) => e.includes('"$ "')));
});

test("countWords code symbols ko word nahi ginta", () => {
  assert.equal(countWords("Docker ek tool hai -> ---"), 4);
});

test("callout-mistake block ka text section words mein gina jata hai", () => {
  const callout = "```callout-mistake\n" + Array.from({ length: 20 }, (_, i) => `w${i}`).join(" ") + "\n```";
  const body = validBody().replace(/(## 12\. Common errors and solutions\n\n)[^\n]+/, `$1${callout}`);
  assert.ok(!errorsOf(body).some((e) => e.includes("Section 12")));
});
