import { create } from "zustand";
import { persist } from "zustand/middleware";

export type LessonStatus = "NotStarted" | "InProgress" | "Completed";

export type LessonProgress = {
  status: LessonStatus;
  lastViewedAt: string;
  completedAt: string | null;
};

type ProgressState = {
  lessons: Record<string, LessonProgress>;
  markViewed: (key: string, now?: Date) => void;
  setCompleted: (key: string, completed: boolean, now?: Date) => void;
  replaceAll: (lessons: Record<string, LessonProgress>) => void;
  reset: () => void;
};

/**
 * Progress hamesha browser mein bhi rehti hai (guest mode). Login hone par
 * `sync.ts` isi store ko server ke saath sync karta hai.
 */
export const useProgress = create<ProgressState>()(
  persist(
    (set) => ({
      lessons: {},
      markViewed: (key, now = new Date()) =>
        set((s) => {
          const prev = s.lessons[key];
          return {
            lessons: {
              ...s.lessons,
              [key]: {
                status: prev?.status === "Completed" ? "Completed" : "InProgress",
                lastViewedAt: now.toISOString(),
                completedAt: prev?.completedAt ?? null,
              },
            },
          };
        }),
      setCompleted: (key, completed, now = new Date()) =>
        set((s) => ({
          lessons: {
            ...s.lessons,
            [key]: {
              status: completed ? "Completed" : "InProgress",
              lastViewedAt: now.toISOString(),
              completedAt: completed ? now.toISOString() : null,
            },
          },
        })),
      replaceAll: (lessons) => set({ lessons }),
      reset: () => set({ lessons: {} }),
    }),
    { name: "dla-progress", version: 1 },
  ),
);
