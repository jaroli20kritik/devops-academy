import type { Manifest, LessonMeta } from "../lib/manifest";

const lesson = (slug: string, order: number): LessonMeta => ({
  slug,
  title: `Lesson ${slug}`,
  order,
  estimatedMinutes: 30,
  prerequisites: [],
  projectStep: null,
  officialDocs: ["https://example.com/docs"],
  contentPath: `modules/x/${slug}.md`,
  words: 2000,
  lastVerified: "2026-12-10",
});

/** Do modules: git (level 1, 2 lessons) aur docker (level 2, 1 lesson) + ek khaali azure (level 4). */
export const manifest: Manifest = {
  schemaVersion: 1,
  modules: [
    {
      slug: "git-github",
      title: "Git aur GitHub",
      level: 1,
      order: 2,
      summary: "Version control",
      prerequisites: [],
      chapters: [
        { slug: "git-basics", title: "Git Basics", difficulty: "beginner", order: 1, summary: "init, add, commit", quizQuestionCount: 3, lessons: [lesson("what-is-git", 1), lesson("first-commit", 2)] },
      ],
    },
    {
      slug: "docker",
      title: "Docker",
      level: 2,
      order: 1,
      summary: "Containers",
      prerequisites: ["git-github"],
      chapters: [
        { slug: "docker-basics", title: "Docker Basics", difficulty: "beginner", order: 1, summary: "images, containers", quizQuestionCount: 6, lessons: [lesson("what-is-docker", 1)] },
      ],
    },
    { slug: "azure", title: "Microsoft Azure", level: 4, order: 1, summary: "Cloud", prerequisites: [], chapters: [] },
  ],
};
