import { computeStats } from "./stats";
import { findLesson, flattenLessons } from "./manifest";
import { manifest } from "../test/fixtures";
import type { LessonProgress } from "./progress";

const p = (status: LessonProgress["status"], at: string): LessonProgress => ({
  status,
  lastViewedAt: at,
  completedAt: status === "Completed" ? at : null,
});

describe("computeStats", () => {
  it("naye user ke liye sab pending, level 1, pehla lesson continue", () => {
    const s = computeStats(manifest, {});
    expect(s.totalModules).toBe(3);
    expect(s.totalLessons).toBe(3);
    expect(s.completed).toBe(0);
    expect(s.pending).toBe(3);
    expect(s.percent).toBe(0);
    expect(s.currentLevel).toBe(1);
    expect(s.continueWith?.key).toBe("git-github/git-basics/what-is-git");
  });

  it("level 1 complete hone pe current level 2, khaali level 4 ignore", () => {
    const s = computeStats(manifest, {
      "git-github/git-basics/what-is-git": p("Completed", "2026-12-01T10:00:00Z"),
      "git-github/git-basics/first-commit": p("Completed", "2026-12-02T10:00:00Z"),
    });
    expect(s.completed).toBe(2);
    expect(s.percent).toBe(67);
    expect(s.currentLevel).toBe(2);
    expect(s.continueWith?.key).toBe("docker/docker-basics/what-is-docker");
  });

  it("in-progress lesson continue card mein aata hai aur recent latest-first hai", () => {
    const s = computeStats(manifest, {
      "git-github/git-basics/what-is-git": p("Completed", "2026-12-01T10:00:00Z"),
      "docker/docker-basics/what-is-docker": p("InProgress", "2026-12-03T10:00:00Z"),
    });
    expect(s.continueWith?.key).toBe("docker/docker-basics/what-is-docker");
    expect(s.recent.map((r) => r.ref.key)).toEqual(["docker/docker-basics/what-is-docker", "git-github/git-basics/what-is-git"]);
  });

  it("saare published lessons complete: level khaali levels pe nahi jata", () => {
    const at = "2026-12-01T10:00:00Z";
    const s = computeStats(manifest, {
      "git-github/git-basics/what-is-git": p("Completed", at),
      "git-github/git-basics/first-commit": p("Completed", at),
      "docker/docker-basics/what-is-docker": p("Completed", at),
    });
    expect(s.percent).toBe(100);
    expect(s.currentLevel).toBe(2);
    expect(s.continueWith).toBeNull();
  });

  it("perModule counts sahi hain", () => {
    const s = computeStats(manifest, { "git-github/git-basics/first-commit": p("Completed", "2026-12-01T10:00:00Z") });
    expect(s.perModule.find((m) => m.slug === "git-github")).toMatchObject({ total: 2, completed: 1 });
    expect(s.perModule.find((m) => m.slug === "azure")).toMatchObject({ total: 0, completed: 0 });
  });
});

describe("navigation", () => {
  it("flattenLessons course order mein lessons deta hai", () => {
    expect(flattenLessons(manifest).map((l) => l.lesson.slug)).toEqual(["what-is-git", "first-commit", "what-is-docker"]);
  });

  it("findLesson module boundary ke across previous/next deta hai", () => {
    const f = findLesson(manifest, "docker/docker-basics/what-is-docker");
    expect(f?.previous?.lesson.slug).toBe("first-commit");
    expect(f?.next).toBeNull();
    expect(findLesson(manifest, "nope/x/y")).toBeNull();
  });
});
