---
slug: issues-rules-and-software-qualities
title: Issues, rules aur software qualities — dashboard ka har issue samajhna
module: sonarqube
difficulty: beginner
order: 1
estimatedMinutes: 45
prerequisites: [first-analysis-dotnet]
projectStep: null
officialDocs:
  - https://docs.sonarsource.com/sonarqube-server/user-guide/code-metrics/changing-modes
  - https://docs.sonarsource.com/sonarqube-community-build/instance-administration/analysis-functions/instance-mode/mqr-mode
  - https://docs.sonarsource.com/sonarqube-server/user-guide/issues/introduction
  - https://rules.sonarsource.com/csharp/
  - https://sonarsource.github.io/rspec/
lastVerified: 2026-12-12
---

## 1. What is it?

**Rule** = ek coding standard jo analyzer check karta hai, jaise "SQL query user input se nahi banni chahiye". Har rule ka ek **RSPEC ID** hota hai (`S3776`, `S2068`...) jo saari languages mein same concept ke liye same rehta hai.

**Issue** = kisi file / line pe rule ka toota hona. Har issue ke saath:

- **Software quality** jo affect hoti hai: **Security**, **Reliability**, **Maintainability**
- **Severity**: Blocker, High, Medium, Low, Info (MQR mode)
- **Status**: Open, Accepted, False positive, Fixed (jaise workflow)
- Explanation ("Why is this an issue?"), fix examples, effort estimate

SonarQube ke do **instance modes** hain (Server 10.8 se):

| | **MQR mode** (Multi-Quality Rule) | **Standard Experience** |
| --- | --- | --- |
| Categorisation | Ek issue kai software qualities ko alag severity se affect kar sakta hai | Ek type: Bug / Vulnerability / Code Smell |
| Severities | Blocker, High, Medium, Low, Info | Blocker, Critical, Major, Minor, Info |
| Kab | Naye setups, zyada accurate picture | Purani teams jo 9.9-style bug / code smell language ki aadi hain |

Saath mein **Security Hotspot** — issue nahi, balki "security-sensitive code, insaan review kare" (advanced chapter).

## 2. Why do we need it?

- Pehli analysis ke baad 800 issues — kis se shuru karein? Severity + quality se priority.
- Developer bolta hai "ye galat issue hai" — status workflow aur reason ke bina sab mark kar dete hain "Won't fix".
- Manager "bugs" poochhta hai, dashboard "Reliability" dikhata hai — mode samjhe bina confusion.
- Same rule C# aur JS mein — RSPEC ID se cross-team baat.

## 3. What problem does it solve?

1. **Prioritisation** → Blocker / High pehle, Info baad mein.
2. **Common language** → rule ID + explanation, personal opinion nahi.
3. **Accountability** → issue assign, status change ka history.
4. **Learning** → har issue ke saath "kyun" aur "kaise fix".

## 4. Simple Hinglish explanation

**Teen software qualities:**

- **Security** — attacker iska fayda utha sakta hai (SQL injection, weak crypto, hard-coded secrets).
- **Reliability** — app galat behave / crash kar sakti hai (null dereference, resource leak, galat comparison).
- **Maintainability** — code samajhna / badalna mushkil (complexity, duplication, unused code).

**MQR severities:** Blocker (turant fix — production crash / data leak ka bada khatra), High (jaldi fix), Medium, Low, Info (koi expected impact nahi).

**Issue workflow (statuses):**

- **Open** — naya / reopened.
- **Accepted** — sahi issue hai, lekin abhi fix nahi karenge (reason likho). Purane versions mein ise "Won't fix" kehte the.
- **False positive** — rule ne galat jagah pakda (comment mein proof).
- **Fixed** — agle analysis mein code theek mila to automatically.

Accepted / False positive karne ke liye project pe "Administer issues" permission chahiye — sabko nahi dena.

**Rule ID padhna:** `S3776` = Cognitive Complexity, `S3923` = saari branches same, `S1854` = dead store, `S2068` = hard-coded credentials. rules.sonarsource.com pe language chuno aur ID search karo.

## 5. Normal-life example

```analogy
Hospital triage: red, yellow, green patients        → Severity: Blocker / High / Medium / Low
Heart, lungs, bones — kaunsa system affect          → Software quality: Security / Reliability / Maintainability
Medical textbook ka disease code (ICD)               → Rule ID (S3776)
"Dekha, abhi operate nahi karenge, monitor"          → Accepted
"Report galat machine ki thi"                        → False positive
Doctor ka review zaroori, test se pakka nahi          → Security Hotspot
```

Farak: hospital mein ek doctor triage karta hai; SonarQube mein triage rules automatically karte hain, lekin "Accepted / False positive" decision insaan ka hai.

## 6. Software development example

EMS frontend ke recorded issues ko rule metadata se jodna — `eslint-plugin-sonarjs` har rule ke saath uska RSPEC link deta hai (`rule-info.mjs`):

```javascript
import sonarjs from "eslint-plugin-sonarjs";
const rules = sonarjs.rules;
for (const id of process.argv.slice(2)) {
  const m = rules[id].meta;
  console.log(`${id}: type=${m.type} | ${m.docs.description} | ${m.docs.url}`);
}
```

C# mein same concepts EMS ke code mein:

```csharp
// S2486 / S108 jaisa: exception nigal liya — Reliability
try { await _payroll.RunAsync(month); }
catch (Exception) { }

// Fix: log + rethrow / handle
catch (Exception ex)
{
    _logger.LogError(ex, "Payroll run failed for {Month}", month);
    throw;
}
```

## 7. Architecture diagram

```mermaid
stateDiagram-v2
    [*] --> Open: analysis ne issue banaya
    Open --> Accepted: team decision (reason ke saath)
    Open --> FalsePositive: rule galat (proof ke saath)
    Open --> Fixed: agle analysis mein code theek
    Accepted --> Open: reopen
    FalsePositive --> Open: reopen
    Fixed --> Open: issue wapas aaya
    Fixed --> [*]
```

Fixed status sirf analysis deta hai; Accepted / False positive insaan ke decision hain jo history mein record hote hain.

## 8. Step-by-step working process

Ek naye issue ko handle karna:

1. Issues tab → filter: **New code**, Software quality = Security / Reliability, Severity = Blocker / High.
2. Issue kholo → "Where is the issue?" (code highlight + secondary locations), "Why is this an issue?", "How can I fix it?".
3. Decide: fix karna hai (best), ya Accepted (business reason), ya False positive (rule galat).
4. Fix → commit → CI analysis → issue automatically **Fixed**.
5. Accepted / FP ho to comment mein reason + ticket link.
6. Bar-bar ek rule false positive de to quality profile review (intermediate chapter), har issue pe alag-alag mark nahi.

## 9. Installation and configuration

- Mode change: Administration → Configuration → General Settings → Mode (admin). Mode badalne se gates / metrics affect ho sakte hain — custom quality gates ke conditions aur API calls (metric keys) check karo.
- Rules browse: SonarQube UI → Rules tab (language, quality, severity filters), ya public rules.sonarsource.com.
- Issue permissions: Project Settings → Permissions → "Administer Issues" sirf leads / architects.
- Local practice: `eslint-plugin-sonarjs` ke rules ka RSPEC mapping (neeche recorded).

## 10. Practical commands and code

Rule metadata nikalna aur ek "password" rule ko test karna:

```terminal
$ node rule-info.mjs cognitive-complexity no-all-duplicated-branches no-dead-store no-hardcoded-passwords
$ npx eslint pw.js; echo "exit: $?"
```

SonarQube server API se issues (lab server pe, token ke saath):

```bash
curl -s -u "$SONAR_TOKEN:" "http://localhost:9000/api/issues/search?componentKeys=ems-api&inNewCodePeriod=true&impactSeverities=BLOCKER,HIGH&ps=20"
```

## 11. Expected output

```terminal
#! recorded: Node 22 + eslint-plugin-sonarjs 4.2.3 (course workspace, Ubuntu 24.04), 12 Dec 2026
$ node rule-info.mjs cognitive-complexity no-all-duplicated-branches no-dead-store no-hardcoded-passwords
total rules: 296 | recommended enabled: 230
cognitive-complexity: type=suggestion | Cognitive Complexity of functions should not be too high | https://sonarsource.github.io/rspec/#/rspec/S3776/javascript
no-all-duplicated-branches: type=problem | All branches in a conditional structure should not have exactly the same implementation | https://sonarsource.github.io/rspec/#/rspec/S3923/javascript
no-dead-store: type=suggestion | Unused assignments should be removed | https://sonarsource.github.io/rspec/#/rspec/S1854/javascript
no-hardcoded-passwords: type=problem | Credentials should not be hard-coded | https://sonarsource.github.io/rspec/#/rspec/S2068/javascript
```

Pichle lesson mein `apiPassword` miss hua tha, to check kiya ki rule on hai ya nahi:

```terminal
#! recorded: ESLint 9.39.5 + eslint-plugin-sonarjs 4.2.3 (course workspace, Ubuntu 24.04), 12 Dec 2026
$ cat pw.js
export const conn = "Server=db2;User=ems;password=Admin@123";
export const p = { password: "Admin@123" };
$ node -e "import('eslint-plugin-sonarjs').then(m=>console.log(m.default.configs.recommended.rules['sonarjs/no-hardcoded-passwords']))"
error
$ npx eslint pw.js; echo "exit: $?"
exit: 0
```

Rule recommended config mein **on** hai, phir bhi in teen patterns pe fire nahi hua. Har rule ka detection logic specific hota hai (aur ESLint plugin ka implementation SonarQube server ke analyzer se alag ho sakta hai). Isliye secrets ke liye dedicated secret scanning (GitHub push protection, Sonar secrets detection jahan available) bhi chahiye.

## 12. Common errors and solutions

```callout-mistake
Galti: Saare annoying issues "False positive" mark kar diye
Kyun: Asli issues chhup gaye; metrics jhoothe.
Solution: FP sirf jab rule galat ho (proof ke saath); business reason ho to Accepted; bar-bar ho to profile review.
```

```callout-mistake
Galti: Mode MQR mein switch kiya, custom quality gate achanak fail
Kyun: Ek issue kai qualities affect kar sakta hai, metrics / counts badalte hain.
Solution: Switch se pehle gate conditions aur API scripts review; staging instance pe try.
```

```callout-mistake
Galti: Info / Low issues pe sprint waste, Blocker pending
Kyun: Priority bina order ke fixing.
Solution: Filter: new code + Security / Reliability + Blocker / High pehle.
```

## 13. Industry-level usage

- Teams weekly "Sonar triage" 15 minute: naye high issues assign, FP / Accepted review.
- Security teams Security quality + hotspots ko alag track karti hain (compliance reports Enterprise edition mein).
- RSPEC IDs internal coding guidelines / PR templates mein reference hote hain.
- Audit: Accepted issues ki list aur reasons audit evidence banti hai.

## 14. Best practices

- Fix > Accept > False positive (is order mein socho).
- Har Accepted / FP pe comment mandatory (team rule).
- Issue admin permission limited.
- Mode ek baar choose karo aur docs / training usi language mein.
- New code issues pehle; purana backlog plan ke saath.
- Rule samjho, sirf warning band mat karo.

## 15. Beginner interview questions

### Q1. SonarQube ki teen software qualities?
Security, Reliability, Maintainability.

### Q2. MQR mode mein severities?
Blocker, High, Medium, Low, Info.

### Q3. Accepted aur False positive mein farak?
Accepted = issue sahi hai lekin abhi fix nahi; False positive = rule ne galat pakda.

### Q4. RSPEC ID kya hai?
Rule ka universal ID (jaise S3776) jo saari languages mein same concept dikhata hai.

## 16. Advanced interview questions

### Q1. MQR mode Standard Experience se kaise behtar picture deta hai?
Standard mein ek rule ka ek type / severity hota hai; MQR mein ek issue har affected quality ke liye alag severity rakhta hai (jaise maintainability High aur reliability Medium), isliye impact ka poora picture aur quality-wise ratings zyada sahi.

### Q2. False positives systematically kaise kam karoge?
Data dekho (kaunse rules sabse zyada FP), rule parameters tune ya rule profile se hatao, code pattern documented ho to suppression comments ke saath; analyzer bug ho to Sonar Community pe report.

### Q3. Linter plugin aur SonarQube server analyzer ke results alag kyun ho sakte hain?
Alag implementations / versions, config (profile vs eslint config), cross-file / data-flow analysis server-side mein zyada, aur kuch rules sirf server editions mein. Isliye IDE / CI dono ko connected mode / same profile se align karte hain.

## 17. Hands-on assignment

- [ ] `rule-info.mjs` chala ke apne issues ke RSPEC pages padho
- [ ] Lab SonarQube pe EMS ke 5 high issues triage karo (fix / accept / FP with reason)
- [ ] Mode setting dekho (MQR / Standard) aur dashboard labels note karo
- [ ] `catch (Exception) { }` wale code dhoondh ke log + rethrow se fix karo
- [ ] Team ke liye "Accepted / FP policy" ka 5-line document likho

## 18. Revision notes

- Rule (RSPEC ID) → Issue (file / line)
- Qualities: Security, Reliability, Maintainability
- MQR severities: Blocker, High, Medium, Low, Info; Standard: Blocker, Critical, Major, Minor, Info + types
- Statuses: Open, Accepted (pehle Won't fix), False positive, Fixed (auto)
- Hotspot ≠ issue (review chahiye)
- Rules ka detection specific — recorded: S2068 rule on, phir bhi patterns miss
