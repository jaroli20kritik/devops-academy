# DevOps Learning Academy – Learn From Zero to Advanced

Ek personal DevOps university: Visual Studio se lekar Git, Docker, GitHub Actions, SonarQube, Azure, Kubernetes, Helm, Prometheus aur Grafana tak — simple Hinglish mein, ASP.NET Core examples ke saath.

**Live website:** https://jaroli20kritik.github.io/devops-academy/ — static frontend, guest mode (progress aapke browser mein save hoti hai). `main` pe push hone par `.github/workflows/pages.yml` khud deploy karta hai.

## Repo mein kya hai

| Folder | Kya hai |
| --- | --- |
| `content/` | Saara learning content — Markdown lessons, quiz JSON, glossary, terminal commands |
| `web/` | React + TypeScript + Tailwind frontend, aur content scripts (validator, manifest, search index) |
| `api/` | ASP.NET Core Web API (.NET 10) — JWT auth, progress, SQL Server |
| `samples/ems/` | Employee Management System — course ka practice project (Phase 5) |
| `docs/` | `ARCHITECTURE.md`, `PROGRESS.md`, `CONTENT-GUIDE.md` |

## Option A — poori website Docker se (recommended)

Zaroorat: Docker Desktop (WSL 2 backend).

```bash
cp .env.example .env        # Windows PowerShell: Copy-Item .env.example .env
# .env kholo aur SQL_SA_PASSWORD + JWT_SIGNING_KEY badlo
docker compose up --build
```

Browser: http://localhost:8080

Teen containers chalte hain: `web` (nginx + React build), `api` (ASP.NET Core), `sqlserver`. API pehli baar start hote hi database schema banati hai aur `content/` se course structure sync karti hai.

## Option B — development mode (bina Docker ke)

**Terminal 1 — frontend** (Node 22+):

```bash
cd web
npm install
npm run dev                 # http://localhost:5173 , /api calls localhost:8080 pe proxy hoti hain
```

**Terminal 2 — API** (.NET 10 SDK, ya Visual Studio mein `api/DevOpsAcademy.sln` kholo aur `DevOpsAcademy.Api` run karo):

```bash
cd api/src/DevOpsAcademy.Api
dotnet run                  # http://localhost:8080
```

Development environment SQLite file (`devops-academy-dev.db`) use karta hai, isliye SQL Server install karne ki zaroorat nahi. SQL Server use karna ho to `appsettings.Development.json` mein `Database:Provider` = `SqlServer` aur connection string set karo.

API band ho tab bhi frontend **Guest mode** mein chalta hai — progress browser mein save hoti hai, login karne par server pe merge ho jati hai.

## Tests

```bash
cd web && npm test                 # Vitest (UI + logic) + content validator tests
cd api && dotnet test              # xUnit unit + integration tests (SQLite, SQL Server nahi chahiye)
```

## Content

```bash
cd web
npm run content:check     # har lesson ke 18 sections, front-matter aur quiz check
npm run content:build     # manifest.json + lessons + search index → web/public/generated
```

Naya lesson likhne ke rules: [`docs/CONTENT-GUIDE.md`](docs/CONTENT-GUIDE.md). Current status: [`docs/PROGRESS.md`](docs/PROGRESS.md).
