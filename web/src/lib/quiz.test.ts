import { bestPercent, recentAttempts, scoreAttempt, selectQuestions, useQuizScores, verdict, type QuizQuestion } from "./quiz";

const q = (id: string, difficulty: QuizQuestion["difficulty"], correctIndex = 0): QuizQuestion => ({
  id,
  difficulty,
  question: `Question ${id}?`,
  options: ["a", "b", "c", "d"],
  correctIndex,
  explanation: "Explanation jo kam se kam bees characters ka hai.",
});

const qs = [q("adv", "advanced", 2), q("beg", "beginner", 1), q("mid", "intermediate", 3), q("beg2", "beginner", 0)];

describe("quiz logic", () => {
  it("selectQuestions filter karta hai aur beginner → advanced order rakhta hai", () => {
    expect(selectQuestions(qs, "all").map((x) => x.id)).toEqual(["beg", "beg2", "mid", "adv"]);
    expect(selectQuestions(qs, "beginner").map((x) => x.id)).toEqual(["beg", "beg2"]);
    expect(selectQuestions(qs, "advanced").map((x) => x.id)).toEqual(["adv"]);
  });

  it("scoreAttempt sahi/galat ginta hai; unanswered galat hai", () => {
    const r = scoreAttempt(qs, { beg: 1, beg2: 3, mid: 3 });
    expect(r).toEqual({ score: 2, total: 4, wrong: ["adv", "beg2"], percent: 50 });
    expect(scoreAttempt([], {}).percent).toBe(0);
  });

  it("verdict thresholds", () => {
    expect(verdict(95)).toMatch(/Shandaar/);
    expect(verdict(70)).toMatch(/Achha/);
    expect(verdict(10)).toMatch(/dobara/);
  });

  it("store attempts save karta hai, 20 tak limit, recent/best sahi", () => {
    const { record } = useQuizScores.getState();
    useQuizScores.getState().reset();
    for (let i = 0; i < 22; i++) {
      record("docker/docker-basics", { at: `2026-12-13T10:${String(i).padStart(2, "0")}:00Z`, difficulty: "all", score: i % 10, total: 9, wrong: [] });
    }
    record("git-github/git-basics", { at: "2026-12-13T11:00:00Z", difficulty: "beginner", score: 3, total: 3, wrong: [] });
    const a = useQuizScores.getState().attempts;
    expect(a["docker/docker-basics"]).toHaveLength(20);
    expect(recentAttempts(a, 2).map((x) => x.key)).toEqual(["git-github/git-basics", "docker/docker-basics"]);
    expect(bestPercent(a["git-github/git-basics"])).toBe(100);
    expect(bestPercent(undefined)).toBeNull();
    expect(localStorage.getItem("dla-quiz-scores")).toContain("git-github/git-basics");
  });
});
