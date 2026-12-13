---
slug: environment-variables-and-shell-config
title: Environment variables aur shell config (.bashrc, PATH)
module: linux
difficulty: intermediate
order: 3
estimatedMinutes: 40
prerequisites: [processes-and-signals]
projectStep: null
officialDocs:
  - https://www.gnu.org/software/bash/manual/html_node/Environment.html
  - https://www.gnu.org/software/bash/manual/html_node/Bash-Startup-Files.html
  - https://learn.microsoft.com/en-us/aspnet/core/fundamentals/configuration/#non-prefixed-environment-variables
  - https://learn.microsoft.com/en-us/aspnet/core/fundamentals/environments
lastVerified: 2026-12-10
---

## 1. What is it?

**Environment variables** key=value pairs hain jo har process ke saath chalte hain aur **child processes ko inherit** hote hain. Programs inse configuration padhte hain.

Common variables:

| Variable | Kya hai |
| --- | --- |
| `HOME` | User ka home folder |
| `USER` | Username |
| `PATH` | Folders ki list (`:` se alag) jahan shell commands dhoondhta hai |
| `SHELL` | Login shell |
| `PWD` | Current folder |
| `LANG` | Language/locale |

**Shell variable vs environment variable:** `X=1` sirf current shell mein; `export X` (ya `export X=1`) ke baad child processes ko bhi milta hai.

**Shell config files** (bash): `~/.bashrc` (har interactive non-login shell — WSL terminal kholne pe), `~/.profile` / `~/.bash_profile` (login shell). Aliases, PATH additions, exports yahan.

ASP.NET Core environment variables se config padhta hai: `ASPNETCORE_ENVIRONMENT`, aur nested keys `__` (double underscore) se: `ConnectionStrings__Ems` = JSON ka `ConnectionStrings:Ems`.

## 2. Why do we need it?

12-factor app principle: **config environment mein, code mein nahi.** DevOps mein har jagah:

- Docker: `docker run -e ASPNETCORE_ENVIRONMENT=Staging`, compose `environment:` / `.env`.
- Kubernetes: `env:` aur `envFrom:` (ConfigMap, Secret).
- GitHub Actions: `env:` aur `${{ secrets.X }}`.
- Azure App Service: App settings = env vars.
- Same Docker image dev, staging, production mein — sirf env vars alag.

`PATH` samajhna zaroori: "dotnet: command not found" = PATH mein .NET ka folder nahi.

## 3. What problem does it solve?

1. **Har environment ke liye alag build** → ek image, alag env vars.
2. **Secrets code/Git mein** → runtime pe env vars (secret stores se injected).
3. **"command not found"** → PATH fix.
4. **Har baar same setup type karna** → `.bashrc` mein permanent.

## 4. Simple Hinglish explanation

Environment variables = **parivaar ke "ghar ke rules"** jo bachchon ko milte hain:

- Papa (parent shell) ne rule banaya `GREETING=Namaste` — sirf apne liye. Bachcha (child process) nahi jaanta.
- `export GREETING` = rule parivaar mein announce — ab har bachcha (naya process) jaanta hai.
- Bachcha apna rule badle to papa pe asar nahi (child → parent kabhi nahi).
- Ek command ke liye temporary rule: `ASPNETCORE_ENVIRONMENT=Development ./app` — sirf us command ke liye.

**PATH** = "dukaanon ki list jahan saman dhoondhna hai". Aap `jq` likhte ho → shell PATH ke har folder mein `jq` dhoondhta hai, pehla mila wahi chalta hai. `which jq` batata hai kaunsa mila.

**Default value (bash):** `${VAR:-default}` — VAR khali/unset ho to default. `${VAR:?message}` — unset ho to error se ruk jao (scripts mein safety).

`.bashrc` mein likha → naye terminal se active; abhi ke shell mein `source ~/.bashrc`.

## 5. Normal-life example

```analogy
Ghar (normal life)                              → Environment
Papa ka apna rule (sirf unke liye)              → Shell variable (X=1)
Parivaar mein announce kiya rule                → export X
Bachche ko rules milte hain, bachcha papa ko nahi → Parent → child inheritance only
"Sirf aaj ke liye" rule                         → VAR=value command
Dukaanon ki list jahan saman milta hai          → PATH
Ghar ki diary jisme rules permanent likhe       → ~/.bashrc
```

Farak: parivaar ke rule baad mein badle to sab bachchon ko pata chal jaata hai; Linux mein process start hone ke baad parent ka env badalne se chalte child pe asar nahi — isliye config change pe app restart (ya Kubernetes pod restart) chahiye.

## 6. Software development example

EMS config (`appsettings.json`):

```json
{
  "ConnectionStrings": { "Ems": "Server=localhost;Database=EmsDb" },
  "Logging": { "LogLevel": { "Default": "Information" } }
}
```

Environment variables se override (JSON se zyada priority, default ASP.NET Core config order mein):

```bash
export ASPNETCORE_ENVIRONMENT=Staging
export ConnectionStrings__Ems="Server=staging-sql;Database=EmsDb;User Id=ems;Password=..."
export Logging__LogLevel__Default=Warning
dotnet Ems.Api.dll
```

Docker:

```bash
docker run -e ASPNETCORE_ENVIRONMENT=Staging -e ConnectionStrings__Ems="..." ems-api:1.1.0
```

Kubernetes (Secret se):

```yaml
env:
  - name: ASPNETCORE_ENVIRONMENT
    value: Staging
  - name: ConnectionStrings__Ems
    valueFrom:
      secretKeyRef: { name: ems-db, key: connection-string }
```

Testing ke liye chhota script `deploy/show-config.sh`:

```bash
#!/bin/bash
echo "Environment: ${ASPNETCORE_ENVIRONMENT:-Production (default)}"
echo "DB: ${ConnectionStrings__Ems:-<not set>}"
```

(ASP.NET Core bhi `ASPNETCORE_ENVIRONMENT` set na ho to Production maanta hai.)

## 7. Architecture diagram

```mermaid
flowchart TB
    RC["~/.bashrc<br/>export EMS_HOME=..."] --> SH["Interactive bash"]
    SH -- "export kiye vars inherit" --> CH["Child: dotnet Ems.Api.dll"]
    SH -. "non-exported vars nahi" .-x CH
    subgraph Prod["Production"]
        K8S["Kubernetes Secret / ConfigMap"] --> POD["Container env"]
        POD --> APP["ASP.NET Core config<br/>env vars > appsettings.{Env}.json > appsettings.json"]
    end
```

Shell se sirf exported variables child processes ko milte hain. Production mein Kubernetes secrets/configmaps container ke env vars bante hain, aur ASP.NET Core unhe JSON files se upar priority deta hai.

## 8. Step-by-step working process

1. Dekho: `echo $VAR`, `printenv VAR`, `env | grep PREFIX`.
2. Current shell: `VAR=value`; children ke liye `export VAR=value`.
3. Ek command ke liye: `VAR=value command`.
4. Hatao: `unset VAR`.
5. Permanent: `~/.bashrc` mein `export ...`, phir `source ~/.bashrc`.
6. PATH mein folder add: `export PATH="$HOME/.dotnet/tools:$PATH"` (`.bashrc` mein).
7. Verify: `which <cmd>`, `type <cmd>`.

## 9. Installation and configuration

Kuch install nahi. `~/.bashrc` additions (EMS developer):

```bash
# EMS
export EMS_HOME="$HOME/src/ems"
export DOTNET_CLI_TELEMETRY_OPTOUT=1
export PATH="$HOME/.dotnet/tools:$PATH"
alias ems='cd "$EMS_HOME"'
```

`.env` files (Docker Compose) — `KEY=value` lines; Git mein `.env.example` commit, `.env` gitignored (Git module).

Secrets ko `.bashrc` mein mat rakho — shell history/backup mein leak. Local dev ke liye .NET User Secrets.

## 10. Practical commands and code

```terminal
$ echo $HOME
$ GREETING="Namaste"
$ bash -c 'echo "child shell: [$GREETING]"'
$ export GREETING
$ bash -c 'echo "child shell: [$GREETING]"'
$ ./deploy/show-config.sh
$ ASPNETCORE_ENVIRONMENT=Development ./deploy/show-config.sh
$ export ConnectionStrings__Ems="Server=localhost,1433;Database=EmsDb"
$ env | grep -E '^(ASPNETCORE|ConnectionStrings)'
$ unset ConnectionStrings__Ems
```

```code-explain
ASPNETCORE_ENVIRONMENT=Development ./deploy/show-config.sh
1. VAR=value       → sirf is ek command ke environment mein set
2. ./deploy/...    → command jo us variable ko dekhegi
3. Baad mein       → current shell mein ASPNETCORE_ENVIRONMENT set nahi rehta
```

## 11. Expected output

```terminal
#! recorded: bash 5.2, Ubuntu 24.04 (course ka cloud workspace), 10 Dec 2026
$ echo $HOME
/home/ravi
$ GREETING="Namaste"
$ echo $GREETING
Namaste
$ bash -c 'echo "child shell: [$GREETING]"'
child shell: []
$ export GREETING
$ bash -c 'echo "child shell: [$GREETING]"'
child shell: [Namaste]
$ ./deploy/show-config.sh
Environment: Production (default)
DB: <not set>
$ ASPNETCORE_ENVIRONMENT=Development ./deploy/show-config.sh
Environment: Development
DB: <not set>
$ export ConnectionStrings__Ems="Server=localhost,1433;Database=EmsDb"
$ ./deploy/show-config.sh
Environment: Production (default)
DB: Server=localhost,1433;Database=EmsDb
$ env | grep -E '^(ASPNETCORE|ConnectionStrings)'
ConnectionStrings__Ems=Server=localhost,1433;Database=EmsDb
$ unset ConnectionStrings__Ems
$ ./deploy/show-config.sh
Environment: Production (default)
DB: <not set>
$ echo 'export EMS_HOME="$HOME/ems"' >> ~/.bashrc
$ grep EMS_HOME ~/.bashrc
export EMS_HOME="$HOME/ems"
$ bash -ic 'echo $EMS_HOME' 2>/dev/null
/home/ravi/ems
```

Dhyan do: export se pehle child shell ko `GREETING` khali mila. One-command `ASPNETCORE_ENVIRONMENT=Development` agli command mein nahi raha (`env | grep` mein nahi dikha). `bash -ic` naya interactive shell hai jo `.bashrc` padhta hai.

## 12. Common errors and solutions

```callout-mistake
Error: "dotnet: command not found" (ya dotnet tools)
Kyun: Install folder PATH mein nahi (manual install / ~/.dotnet/tools).
Solution: `export PATH="$HOME/.dotnet:$HOME/.dotnet/tools:$PATH"` .bashrc mein; naya terminal; `which dotnet`.
```

```callout-mistake
Galti: `.bashrc` badla lekin asar nahi
Kyun: Current shell purani config se chal raha.
Solution: `source ~/.bashrc` ya naya terminal.
```

```callout-mistake
Galti: `ConnectionStrings:Ems` naam se env var Linux pe
Kyun: Linux env var names mein `:` support nahi hota sab jagah (bash export fail).
Solution: `__` use karo: `ConnectionStrings__Ems` — ASP.NET Core ise `:` maanta hai.
```

```callout-mistake
Galti: `export DB_PASSWORD=...` terminal mein type karna / .bashrc mein rakhna
Kyun: Shell history (`~/.bash_history`), screen shares, backups mein leak.
Solution: Local: User Secrets; CI/servers: secret stores se inject; history se bachna ho to `read -s` se input.
```

## 13. Industry-level usage

- Kubernetes: ConfigMaps (non-secret) aur Secrets (sensitive) → env vars ya mounted files.
- GitHub Actions: workflow/job/step `env`, `secrets`, `vars` contexts.
- Azure App Service / Container Apps: app settings = env vars; Key Vault references.
- 12-factor: build ek baar, config per environment.
- Secret rotation ke baad pods restart (env vars process start pe hi padhe jaate hain).

## 14. Best practices

- Config env vars se, secrets secret stores se (env vars mein inject, code/Git mein kabhi nahi).
- .NET ke liye `__` nested keys.
- Scripts mein `${VAR:?}` jaise guards.
- PATH mein naye folders aage/peeche soch ke (pehla match jeetta hai).
- `.bashrc` mein sirf personal convenience; team config repo mein (`.env.example`).
- `env` output share karne se pehle secrets mask.

## 15. Beginner interview questions

### Q1. Environment variable kya hai?
Process ke saath chalne wala key=value config jo child processes inherit karte hain.

### Q2. `export` kya karta hai?
Shell variable ko environment variable bana deta hai taaki child processes ko mile.

### Q3. PATH kya hai?
`:` se alag folders ki list jahan shell commands (executables) dhoondhta hai.

### Q4. Variable permanent kaise karte hain?
`~/.bashrc` (ya `~/.profile`) mein `export VAR=value`, phir `source ~/.bashrc`.

## 16. Advanced interview questions

### Q1. ASP.NET Core mein appsettings.json aur env vars ki priority?
Default host builder order (baad wala jeetta hai): appsettings.json → appsettings.{Environment}.json → user secrets (Development) → environment variables → command-line args. Isliye env vars JSON ko override karte hain.

### Q2. Kubernetes mein Secret badla lekin app purani value use kar rahi — kyun?
Env vars container start pe set hote hain; Secret update se running pod ke env vars nahi badalte. Pod restart/rollout chahiye (ya secret ko volume ke roop mein mount karke app reload kare).

### Q3. `.bashrc` aur `.profile` mein farak?
.profile/.bash_profile login shells (SSH login) pe; .bashrc interactive non-login shells pe. Ubuntu ka .profile .bashrc ko source karta hai. Non-interactive scripts dono nahi padhte — isliye CI scripts mein `.bashrc` pe depend mat karo.

### Q4. Env vars mein secrets ke risks?
`/proc/<pid>/environ` se same user/root padh sakta hai, crash dumps/logs/`env` output mein leak, child processes inherit karte hain. Alternatives: mounted secret files (restricted permissions), managed identity / workload identity (secret hi nahi).

## 17. Hands-on assignment

- [ ] `GREETING` export ke pehle aur baad child shell mein test karo
- [ ] `show-config.sh` banao aur teen tareekon se `ASPNETCORE_ENVIRONMENT` set karke chalao
- [ ] EMS API ko `ConnectionStrings__Ems` env var ke saath chalao aur check karo config override hua
- [ ] `.bashrc` mein `EMS_HOME` aur `ems` alias add karo; naya terminal khol ke test
- [ ] `echo $PATH | tr ':' '\n'` se apna PATH dekho; `which -a python3` se multiple matches dekho
- [ ] `.env.example` banao EMS ke saare required variables ke saath (values nahi)

## 18. Revision notes

- Env vars parent → child inherit; ulta nahi
- `X=1` (shell only), `export X=1` (children), `X=1 cmd` (ek command), `unset X`
- Dekho: `echo $X`, `printenv`, `env | grep`
- PATH: folders list; `which`, `type`; `.bashrc` mein extend
- `${VAR:-default}`, `${VAR:?error}`
- `.bashrc` (interactive), `.profile` (login); `source ~/.bashrc`
- ASP.NET Core: `ASPNETCORE_ENVIRONMENT`, `Section__Key` (`__` = `:`), env vars > JSON
- Secrets: env vars mein inject, history/.bashrc/Git mein nahi
