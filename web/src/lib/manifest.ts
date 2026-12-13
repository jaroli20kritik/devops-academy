import { useQuery } from "@tanstack/react-query";

export type Difficulty = "beginner" | "intermediate" | "advanced";

export type LessonMeta = {
  slug: string;
  title: string;
  order: number;
  estimatedMinutes: number;
  prerequisites: string[];
  projectStep: number | null;
  officialDocs: string[];
  contentPath: string;
  words: number;
  lastVerified: string;
};

export type ChapterMeta = {
  slug: string;
  title: string;
  difficulty: Difficulty;
  order: number;
  summary: string;
  quizQuestionCount: number;
  lessons: LessonMeta[];
};

export type ModuleMeta = {
  slug: string;
  title: string;
  level: number;
  order: number;
  summary: string;
  prerequisites: string[];
  chapters: ChapterMeta[];
};

export type Manifest = { schemaVersion: number; modules: ModuleMeta[] };

/** Ek lesson ki poori location — navigation aur progress ke liye. */
export type LessonRef = {
  key: string; // "docker/docker-basics/what-is-docker"
  url: string;
  module: ModuleMeta;
  chapter: ChapterMeta;
  lesson: LessonMeta;
};

export const LEVELS: Record<number, string> = {
  1: "Foundation",
  2: "Containerization",
  3: "Automation",
  4: "Cloud",
  5: "Orchestration",
  6: "Monitoring",
  7: "Advanced DevOps",
};

export const DIFFICULTY_LABEL: Record<Difficulty, string> = {
  beginner: "Beginner",
  intermediate: "Intermediate",
  advanced: "Advanced",
};

export const lessonKey = (module: string, chapter: string, lesson: string) => `${module}/${chapter}/${lesson}`;

/** Course order mein saare lessons: level → module → difficulty → chapter → lesson. */
export function flattenLessons(manifest: Manifest): LessonRef[] {
  const out: LessonRef[] = [];
  for (const module of manifest.modules) {
    for (const chapter of module.chapters) {
      for (const lesson of chapter.lessons) {
        out.push({
          key: lessonKey(module.slug, chapter.slug, lesson.slug),
          url: `/modules/${module.slug}/${chapter.slug}/${lesson.slug}`,
          module,
          chapter,
          lesson,
        });
      }
    }
  }
  return out;
}

export function findLesson(manifest: Manifest, key: string) {
  const all = flattenLessons(manifest);
  const index = all.findIndex((l) => l.key === key);
  if (index < 0) return null;
  return { current: all[index]!, previous: all[index - 1] ?? null, next: all[index + 1] ?? null };
}

export async function fetchManifest(): Promise<Manifest> {
  const res = await fetch(`${import.meta.env.BASE_URL}generated/manifest.json`);
  if (!res.ok) throw new Error(`Manifest load nahi hua (HTTP ${res.status})`);
  return res.json();
}

export function useManifest() {
  return useQuery({ queryKey: ["manifest"], queryFn: fetchManifest, staleTime: Infinity });
}

export function useLessonBody(contentPath: string | undefined) {
  return useQuery({
    queryKey: ["lesson", contentPath],
    enabled: !!contentPath,
    staleTime: Infinity,
    queryFn: async () => {
      const res = await fetch(`${import.meta.env.BASE_URL}generated/content/${contentPath}`);
      if (!res.ok) throw new Error(`Lesson load nahi hua (HTTP ${res.status})`);
      return res.text();
    },
  });
}
