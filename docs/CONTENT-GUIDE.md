# Content Guide — naya lesson kaise likhein

Har lesson ek Markdown file hai. `npm run content:check` (folder `web/`) neeche ke saare rules check karta hai; koi error ho to CI fail hogi.

## 1. File location

```
content/modules/<module>/<difficulty>/<NN-chapter-slug>/<NN-lesson-slug>.md
```

Har chapter folder mein `chapter.json` aur `quiz.json` bhi chahiye.

## 2. Front-matter (zaroori fields)

```yaml
---
slug: what-is-docker            # lowercase-kebab-case
title: Docker kya hai?
module: docker                  # module folder name se match
difficulty: beginner            # folder name se match
order: 1
estimatedMinutes: 40            # 5–180
prerequisites: []               # doosre lesson slugs
projectStep: null               # EMS project ka step 1–16, ya null
officialDocs:                   # kam se kam 1 official link
  - https://docs.docker.com/get-started/docker-overview/
lastVerified: 2026-12-10        # jis din official docs se check kiya
---
```

## 3. Fixed 18 sections (exact headings, isi order mein)

```
## 1. What is it?
## 2. Why do we need it?
## 3. What problem does it solve?
## 4. Simple Hinglish explanation
## 5. Normal-life example
## 6. Software development example
## 7. Architecture diagram
## 8. Step-by-step working process
## 9. Installation and configuration
## 10. Practical commands and code
## 11. Expected output
## 12. Common errors and solutions
## 13. Industry-level usage
## 14. Best practices
## 15. Beginner interview questions
## 16. Advanced interview questions
## 17. Hands-on assignment
## 18. Revision notes
```

## 4. Validator rules

| Rule | Level |
| --- | --- |
| Exactly 18 sections, exact headings, sahi order | error |
| Har section mein kam se kam 15 words explanation | error |
| Poore lesson mein kam se kam 1200 words explanation | error |
| Section 7 mein ```` ```mermaid ```` diagram | error |
| Section 10 mein kam se kam ek code / command block | error |
| Section 15 aur 16 mein kam se kam 3 questions, `### Q1. ...` format | error |
| Section 17 mein kam se kam 2 `- [ ]` tasks | error |
| Section 18 mein kam se kam 5 bullet points | error |
| `terminal` block mein command `$ ` se shuru | error |
| Code block band nahi hua | error |
| Code block bina language ya unknown language | warning |

Word count mein normal text ke saath `callout-mistake`, `analogy`, `visual-steps` aur `code-explain` blocks ka text bhi gina jata hai; normal code blocks nahi.

## 5. Custom blocks

| Block | Kab use karein |
| --- | --- |
| `mermaid` | Diagram / flowchart |
| `terminal` | Command (`$ ` se) + sample output. Website pe "SIMULATED OUTPUT" badge ke saath dikhta hai |
| `terminal` + pehli line `#! recorded: <tool version, OS>` | Output asli run se copy kiya gaya hai. "RECORDED OUTPUT" (green) badge. Sirf tab use karo jab command sach mein chalayi ho |
| `code-explain` | Pehli line code, phir numbered line-by-line explanation |
| `before-after` | Bad code vs improved code |
| `callout-mistake` | Common error / beginner galti, uska reason aur solution |
| `analogy` | Normal-life cheez → technical cheez mapping |
| `visual-steps` | Installation jaise numbered steps |

## 6. Writing rules

- Explanation Hinglish mein, technical terms English mein (container, image, pipeline).
- Har analogy ke baad batao ki technically kya hota hai — sirf analogy kaafi nahi.
- Examples ASP.NET Core / EMS project se.
- Version, price, free-tier limits official page se check karo aur `lastVerified` update karo.
- Jo command ya config test nahi hua, uske liye "tested" mat likho; expected output ke saath note do ki IDs / versions alag ho sakte hain.

## 7. Quiz format (`quiz.json`)

```json
{
  "questions": [
    {
      "id": "docker-basics-image-vs-container",
      "difficulty": "beginner",
      "question": "…",
      "options": ["…", "…", "…", "…"],
      "correctIndex": 1,
      "explanation": "Kyun ye answer sahi hai — detail mein"
    }
  ]
}
```

Har chapter mein kam se kam 3 questions; har difficulty ka kam se kam ek question (warna warning). Question `id` poore course mein unique.

## 8. Practice content (Phase 4)

Sab files `content/` mein; `npm run content:check` inhe bhi validate karta hai.

| File | Kya hai | Validator kya check karta hai |
| --- | --- | --- |
| `terminal/commands/<git\|docker\|kubectl\|linux>.json` | Simulated terminal ke commands + guided challenges | Regex compile, har `example` pehle apne hi command (ya same-pattern variant) se match, `{var}` placeholders defined, lesson links exist, aur **har challenge ke hints engine mein chala ke poore hote hain** |
| `glossary.json` | A–Z terms | Duplicate terms, module aur lesson links |
| `interview/<module>.json` | basic / intermediate / scenario questions | Ids unique, file naam = module, lesson links, teeno levels maujood (warning) |
| `playground/examples.json` | Code playground examples | Explanation line ranges code ke andar, module/lesson links |

Assignments page alag file se nahi banta — har lesson ke **section 17** ke `- [ ]` items build ke waqt nikaale jaate hain.

**Terminal command ke rules:**

- `match` poore command ka regex hai (engine `^(?:…)$` lagata hai, extra spaces normalize karta hai). `$1`… output mein capture groups.
- Same `match` wale kai entries = **state variants**. Engine pehla variant chunta hai jiske saare `requires` flags set hon aur koi `unless` flag set na ho. Koi na mile to pehla `missing` output (asli tool ka error).
- `sets` / `clears` flags state badalte hain. Variant order matter karta hai — specific pehle, general baad mein.
- Output asli tool jaisa hona chahiye. Jahan asli run se liya ja sakta hai (Git, Linux), wahan se lo. Page pe har jagah **SIMULATED** label hai — kabhi "real" claim mat karo.

**Playground ke rules:** `checkedWith` mein saaf likho kis tool se check hua (actionlint, promtool, bicep build…) ya "Not compiled/Not built". `output.kind` = `recorded` sirf asli run ke liye (note mein kahan/kab), warna `expected`.
