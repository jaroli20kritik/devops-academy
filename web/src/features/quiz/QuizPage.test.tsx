import { fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { routes } from "../../app/router";
import { manifest } from "../../test/fixtures";
import { useQuizScores } from "../../lib/quiz";

const quizFile = {
  module: "git-github",
  chapter: "git-basics",
  questions: [
    { id: "g1", difficulty: "beginner", question: "Git kya hai?", options: ["VCS", "Editor", "OS", "DB"], correctIndex: 0, explanation: "Git ek distributed version control system hai." },
    { id: "g2", difficulty: "intermediate", question: "Staging area kya hai?", options: ["Remote", "Index", "Branch", "Tag"], correctIndex: 1, explanation: "Staging area ko index bhi kehte hain." },
    { id: "g3", difficulty: "advanced", question: "Rebase kya karta hai?", options: ["Delete", "Merge commit", "Commits replay", "Clone"], correctIndex: 2, explanation: "Rebase commits ko naye base pe replay karta hai." },
  ],
};

function renderAt(path: string) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      if (url === "/generated/manifest.json") return new Response(JSON.stringify(manifest));
      if (url === "/generated/quizzes/git-github/git-basics.json") return new Response(JSON.stringify(quizFile));
      return new Response("not found", { status: 404 });
    }),
  );
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
}

describe("quiz page", () => {
  beforeEach(() => useQuizScores.getState().reset());
  afterEach(() => vi.unstubAllGlobals());

  it("poora flow: start → answer → explanation → result → review → score saved", async () => {
    renderAt("/quiz/git-github/git-basics");
    fireEvent.click(await screen.findByRole("button", { name: "Quiz start karo" }));

    expect(screen.getByText("Question 1 / 3")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("radio", { name: /VCS/ }));
    expect(screen.getByRole("status")).toHaveTextContent("Sahi!");
    expect(screen.getByRole("status")).toHaveTextContent("distributed version control");
    fireEvent.click(screen.getByRole("button", { name: "Next question →" }));

    // Galat jawab, keyboard se (option 1 = Remote)
    fireEvent.keyDown(window, { key: "1" });
    expect(screen.getByRole("status")).toHaveTextContent("Galat — sahi jawab B hai.");
    fireEvent.click(screen.getByRole("button", { name: "Next question →" }));

    fireEvent.click(screen.getByRole("radio", { name: /Commits replay/ }));
    fireEvent.click(screen.getByRole("button", { name: "Result dekho" }));

    expect(screen.getByLabelText("Score 2 out of 3")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Galat answers review karo (1)" }));
    const review = screen.getByRole("region", { name: "Galat answers" });
    expect(review).toHaveTextContent("Aapka jawab: A. Remote");
    expect(review).toHaveTextContent("Sahi jawab: B. Index");

    const saved = useQuizScores.getState().attempts["git-github/git-basics"];
    expect(saved).toHaveLength(1);
    expect(saved![0]).toMatchObject({ score: 2, total: 3, wrong: ["g2"], difficulty: "all" });

    // Sirf galat wale dobara → 1 question
    fireEvent.click(screen.getByRole("button", { name: "Sirf galat wale dobara" }));
    expect(screen.getByText("Question 1 / 1")).toBeInTheDocument();
  });

  it("level filter sirf us level ke questions deta hai", async () => {
    renderAt("/quiz/git-github/git-basics");
    fireEvent.click(await screen.findByRole("button", { name: "Advanced (1)" }));
    fireEvent.click(screen.getByRole("button", { name: "Quiz start karo" }));
    expect(screen.getByText("Rebase kya karta hai?")).toBeInTheDocument();
    expect(screen.getByText("Question 1 / 1")).toBeInTheDocument();
  });

  it("quizzes index chapters aur best score dikhata hai", async () => {
    useQuizScores.getState().record("git-github/git-basics", { at: "2026-12-13T10:00:00Z", difficulty: "all", score: 2, total: 3, wrong: ["g2"] });
    renderAt("/quiz");
    expect(await screen.findByRole("heading", { name: "Chapter quizzes" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Git Basics.*Best 67%/ })).toHaveAttribute("href", "/quiz/git-github/git-basics");
    expect(screen.getByRole("link", { name: /Docker Basics.*Not tried/ })).toBeInTheDocument();
  });

  it("unknown chapter pe friendly error", async () => {
    renderAt("/quiz/git-github/nope");
    expect(await screen.findByRole("alert")).toHaveTextContent("Ye quiz nahi mila");
  });
});
