import { flattenLessons, type LessonRef, type Manifest } from "./manifest";
import type { LessonProgress } from "./progress";

export type DashboardStats = {
  totalModules: number;
  totalLessons: number;
  completed: number;
  pending: number;
  percent: number;
  /** Sabse chhota level jisme abhi kuch pending hai (1–7). */
  currentLevel: number;
  recent: { ref: LessonRef; progress: LessonProgress }[];
  continueWith: LessonRef | null;
  perModule: { slug: string; title: string; level: number; total: number; completed: number }[];
};

export function computeStats(manifest: Manifest, lessons: Record<string, LessonProgress>): DashboardStats {
  const all = flattenLessons(manifest);
  const isDone = (r: LessonRef) => lessons[r.key]?.status === "Completed";
  const completed = all.filter(isDone).length;
  const total = all.length;

  // Current level = sabse chhota level jisme kuch pending hai. Sab published lessons complete hon
  // to wo level jahan tak content hai (khaali "coming soon" levels pe nahi kood-te).
  const pendingLevels = all.filter((r) => !isDone(r)).map((r) => r.module.level);
  const contentLevels = all.map((r) => r.module.level);
  const currentLevel = pendingLevels.length ? Math.min(...pendingLevels) : contentLevels.length ? Math.max(...contentLevels) : 1;

  const recent = all
    .filter((r) => lessons[r.key])
    .map((ref) => ({ ref, progress: lessons[ref.key]! }))
    .sort((a, b) => b.progress.lastViewedAt.localeCompare(a.progress.lastViewedAt))
    .slice(0, 5);

  const inProgress = recent.find((r) => r.progress.status === "InProgress")?.ref;
  const continueWith = inProgress ?? all.find((r) => !isDone(r)) ?? null;

  const perModule = manifest.modules.map((m) => {
    const mine = all.filter((r) => r.module.slug === m.slug);
    return { slug: m.slug, title: m.title, level: m.level, total: mine.length, completed: mine.filter(isDone).length };
  });

  return {
    totalModules: manifest.modules.length,
    totalLessons: total,
    completed,
    pending: total - completed,
    percent: total === 0 ? 0 : Math.round((completed / total) * 100),
    currentLevel,
    recent,
    continueWith,
    perModule,
  };
}
