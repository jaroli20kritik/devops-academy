import { useQuery } from "@tanstack/react-query";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { Difficulty } from "./manifest";

export type QuizQuestion = {
  id: string;
  difficulty: Difficulty;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
};

export type QuizFile = { module: string; chapter: string; questions: QuizQuestion[] };

export type DifficultyFilter = Difficulty | "all";

export type QuizAttempt = {
  at: string;
  difficulty: DifficultyFilter;
  score: number;
  total: number;
  /** Galat jawab wale question ids — "review wrong answers" aur dobara practice ke liye. */
  wrong: string[];
};

export const quizKey = (module: string, chapter: string) => `${module}/${chapter}`;

const ORDER: Record<Difficulty, number> = { beginner: 0, intermediate: 1, advanced: 2 };

/** Filter ke hisaab se questions, beginner → advanced order mein. */
export function selectQuestions(questions: QuizQuestion[], filter: DifficultyFilter): QuizQuestion[] {
  return questions
    .filter((q) => filter === "all" || q.difficulty === filter)
    .map((q, i) => ({ q, i }))
    .sort((a, b) => ORDER[a.q.difficulty] - ORDER[b.q.difficulty] || a.i - b.i)
    .map(({ q }) => q);
}

/** answers[questionId] = chosen option index. Jo question answer nahi hua wo galat gina jata hai. */
export function scoreAttempt(questions: QuizQuestion[], answers: Record<string, number>) {
  const wrong = questions.filter((q) => answers[q.id] !== q.correctIndex).map((q) => q.id);
  const score = questions.length - wrong.length;
  return { score, total: questions.length, wrong, percent: questions.length ? Math.round((score / questions.length) * 100) : 0 };
}

export function verdict(percent: number) {
  if (percent >= 90) return "Shandaar! Ye chapter pakka ho gaya.";
  if (percent >= 70) return "Achha score. Galat answers ek baar review kar lo.";
  if (percent >= 50) return "Theek hai, lekin chapter ke lessons dobara dekhna faydemand rahega.";
  return "Chapter ke lessons phir se padho, phir quiz dobara try karo.";
}

type QuizState = {
  attempts: Record<string, QuizAttempt[]>;
  record: (key: string, attempt: QuizAttempt) => void;
  reset: () => void;
};

const MAX_ATTEMPTS = 20;

/** Scores browser mein save hote hain (guest mode); purane attempts 20 ke baad hat jaate hain. */
export const useQuizScores = create<QuizState>()(
  persist(
    (set) => ({
      attempts: {},
      record: (key, attempt) =>
        set((s) => ({ attempts: { ...s.attempts, [key]: [...(s.attempts[key] ?? []), attempt].slice(-MAX_ATTEMPTS) } })),
      reset: () => set({ attempts: {} }),
    }),
    { name: "dla-quiz-scores", version: 1 },
  ),
);

/** Saare chapters ke attempts, naye pehle. */
export function recentAttempts(attempts: Record<string, QuizAttempt[]>, limit = 5) {
  return Object.entries(attempts)
    .flatMap(([key, list]) => list.map((a) => ({ key, ...a })))
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, limit);
}

export function bestPercent(list: QuizAttempt[] | undefined) {
  if (!list?.length) return null;
  return Math.max(...list.map((a) => (a.total ? Math.round((a.score / a.total) * 100) : 0)));
}

export function useQuizFile(module: string, chapter: string) {
  return useQuery({
    queryKey: ["quiz", module, chapter],
    staleTime: Infinity,
    queryFn: async (): Promise<QuizFile> => {
      const res = await fetch(`${import.meta.env.BASE_URL}generated/quizzes/${module}/${chapter}.json`);
      if (!res.ok) throw new Error(`Quiz load nahi hua (HTTP ${res.status})`);
      return res.json();
    },
  });
}
