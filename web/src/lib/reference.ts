import { useQuery } from "@tanstack/react-query";
import { create } from "zustand";
import { persist } from "zustand/middleware";

export type GlossaryTerm = { term: string; aka: string[]; definition: string; example?: string; modules: string[]; lesson?: string };
export type InterviewLevel = "basic" | "intermediate" | "scenario";
export type InterviewQuestion = { id: string; level: InterviewLevel; question: string; answer: string; followUp?: string; lesson?: string };
export type InterviewSet = { module: string; questions: InterviewQuestion[] };
export type AssignmentLesson = {
  key: string;
  url: string;
  module: string;
  moduleTitle: string;
  chapterTitle: string;
  lessonTitle: string;
  difficulty: "beginner" | "intermediate" | "advanced";
  items: string[];
};

/** generated/ folder ki read-only JSON files (glossary, interview, assignments). */
export function useGenerated<T>(file: string) {
  return useQuery({
    queryKey: ["generated", file],
    staleTime: Infinity,
    queryFn: async (): Promise<T> => {
      const res = await fetch(`${import.meta.env.BASE_URL}generated/${file}`);
      if (!res.ok) throw new Error(`${file} load nahi hua (HTTP ${res.status})`);
      return res.json();
    },
  });
}

/** Glossary sort/group: leading "." ignore, A–Z letter, baaki "#". */
export function letterOf(term: string) {
  const c = term.replace(/^\./, "").charAt(0).toUpperCase();
  return /[A-Z]/.test(c) ? c : "#";
}

export function searchGlossary(terms: GlossaryTerm[], query: string, module: string | null) {
  const q = query.trim().toLowerCase();
  return terms.filter(
    (t) =>
      (!module || t.modules.includes(module)) &&
      (!q || t.term.toLowerCase().includes(q) || t.aka.some((a) => a.toLowerCase().includes(q)) || t.definition.toLowerCase().includes(q)),
  );
}

/** Assignment checklist ticks (key = lessonKey#itemIndex) aur interview "practice kiya" marks. */
export const usePractice = create<{
  ticks: Record<string, true>;
  toggle: (key: string) => void;
  reset: () => void;
}>()(
  persist(
    (set) => ({
      ticks: {},
      toggle: (key) =>
        set((s) => {
          const next = { ...s.ticks };
          if (next[key]) delete next[key];
          else next[key] = true;
          return { ticks: next };
        }),
      reset: () => set({ ticks: {} }),
    }),
    { name: "dla-practice", version: 1 },
  ),
);
