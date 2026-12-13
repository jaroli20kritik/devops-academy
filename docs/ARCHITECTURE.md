# Architecture

Ye file approved plan ka short engineering version hai. Poora plan (diagrams, decisions, curriculum) "DevOps Learning Academy – Architecture and Implementation Plan" doc mein hai.

## Approved decisions (10 Dec 2026)

| # | Decision | Choice |
| --- | --- | --- |
| 1 | IDE | **Changed 10 Dec 2026:** Visual Studio 2026 + .NET 10 (VS 2022 .NET 10 targeting officially support nahi karta). Jahan VS 2022 alag hai wahan lesson mein note |
| 2 | .NET | .NET 10 LTS |
| 3 | App type | Full-stack: React SPA + ASP.NET Core API + SQL Server, `docker compose` se local; guest mode (localStorage) |
| 4 | Content storage | Markdown + JSON files in Git; DB mein sirf users, progress, quiz attempts |
| 5 | Content rollout | Pehle Docker pilot module, approval ke baad baaki modules |
| 6 | Delivery | Zip per phase jab tak GitHub repo connect nahi hota |
| 7 | Extra modules | Linux, Networking, Advanced DevOps add kiye (total 11) |

## Runtime

```
Browser (React SPA)
   │  HTTPS
   ▼
web (nginx) ── serves static bundle, lesson Markdown, manifest, search index
   │  /api/*  (reverse proxy)
   ▼
api (ASP.NET Core, .NET 10) ── JWT auth, progress, quiz scoring, /health, /metrics
   │  EF Core
   ▼
sqlserver (SQL Server container)
```

Build time: `content/` → `content:check` (validator) → `manifest.json` + search index → web bundle.
API startup: `manifest.json` → upsert Modules / Chapters / Lessons / QuizQuestions in DB (by slug / external id).

## Content layout

```
content/modules/<module>/module.json
content/modules/<module>/<beginner|intermediate|advanced>/<NN-chapter>/chapter.json
content/modules/<module>/<difficulty>/<NN-chapter>/quiz.json
content/modules/<module>/<difficulty>/<NN-chapter>/<NN-lesson>.md
```

Note: plan doc mein lesson path `content/modules/docker/beginner/01-what-is-docker.md` likha tha. Implementation mein beech mein ek chapter folder add hua (`01-docker-basics/`), kyunki DB mein Chapter → Lessons relation hai aur quiz chapter-level pe hai.

## Database (15 tables)

- Users, RefreshTokens
- Modules, ModulePrerequisites, Chapters, Lessons, QuizQuestions, QuizOptions, Assignments
- LessonProgress, QuizAttempts, QuizAttemptAnswers, AssignmentProgress, Bookmarks, ActivityLog

Column-level detail plan doc ke "Database schema" section mein hai. Phase 2 mein plan se ye do columns add hue:

- `Lessons.LessonKey` (unique, `module/chapter/lesson`) — frontend isi key se progress bhejta hai, isliye API ko numeric id ki zaroorat nahi.
- `Lessons.IsPublished` — content repo se lesson hate to row delete nahi hoti, sirf unpublish; purani progress history bachi rehti hai.

Schema abhi `EnsureCreated` se banta hai. Pehli EF migration (`InitialCreate`) .NET SDK wali machine pe banegi; uske baad API startup pe `Migrate()` chalega (`DatabaseInitializer`).

`Database:Provider` = `SqlServer` (Docker / production) ya `Sqlite` (development + integration tests).

## API (Phase 2 mein bane endpoints)

| Method + route | Auth | Kaam |
| --- | --- | --- |
| POST `/api/v1/auth/register` | No | 201 + access token; refresh token HttpOnly cookie `dla_refresh` (Path `/api/v1/auth`) |
| POST `/api/v1/auth/login` | No | 200 / 401 |
| POST `/api/v1/auth/refresh` | Cookie | Rotation; purana (revoked) token dobara aaye to user ke saare tokens revoke |
| POST `/api/v1/auth/logout` | Cookie | Refresh token revoke + cookie clear |
| GET `/api/v1/me` | Bearer | Current user |
| GET `/api/v1/progress` | Bearer | `{ lessons: [{ lessonKey, status, lastViewedAt, completedAt }] }` |
| GET `/api/v1/progress/summary` | Bearer | total, completed, pending, percent, currentLevel |
| PUT `/api/v1/progress/lessons/{module}/{chapter}/{lesson}` | Bearer | `{ status }` → 204 / 404 / 400 |
| POST `/api/v1/progress/import-guest` | Bearer | Guest progress merge (Completed kabhi downgrade nahi, earliest completion, future dates clamp) |
| GET `/api/v1/modules` | No | Course structure DB se |
| GET `/api/v1/health/live`, `/api/v1/health/ready` | No | Kubernetes probes (ready = DB connect check) |
| GET `/metrics` | Internal | Prometheus; nginx isse public nahi karta |

Plan se change: progress PUT ab numeric `lessonId` ki jagah lesson path leta hai. Auth endpoints pe rate limit: 10 requests / minute / IP (`RateLimit:AuthPerMinute`).

Quiz, terminal, playground, glossary, interview aur assignments abhi **frontend-only** hain (Phase 4): data `content/` se build hokar `web/public/generated/` mein jaata hai, aur scores/ticks browser localStorage mein. Server-side quiz scoring aur assignment/bookmark endpoints (`POST /quizzes/attempts` …) baaki hain — .NET SDK ke bina API compile/test nahi ho sakti, isliye abhi nahi likhe. Trade-off: guest/static mode mein scoring browser mein hoti hai, isliye `generated/quizzes/*.json` mein correct answers hain (manifest mein nahi). Jab server scoring aayegi, logged-in users ke liye answers API se hi aayenge.
