import { act, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { routes } from "./router";
import { manifest } from "../test/fixtures";
import { useProgress } from "../lib/progress";

const lessonBody = "## 1. What is it?\n\nDocker ek platform hai.\n";

function renderAt(path: string) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      if (url === "/generated/manifest.json") return new Response(JSON.stringify(manifest));
      if (url.startsWith("/generated/content/")) return new Response(lessonBody);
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

describe("app", () => {
  beforeEach(() => useProgress.getState().reset());
  afterEach(() => vi.unstubAllGlobals());

  it("dashboard counts aur start card dikhata hai", async () => {
    renderAt("/");
    expect(await screen.findByText("START HERE")).toBeInTheDocument();
    expect(screen.getByText("Total modules").nextSibling).toHaveTextContent("3");
    expect(screen.getByText("Pending lessons").nextSibling).toHaveTextContent("3");
    expect(screen.getByRole("link", { name: "Start lesson" })).toHaveAttribute("href", "/modules/git-github/git-basics/what-is-git");
  });

  it("lesson page content dikhata hai, view record karta hai, aur Mark as Completed kaam karta hai", async () => {
    renderAt("/modules/docker/docker-basics/what-is-docker");
    expect(await screen.findByText("Docker ek platform hai.")).toBeInTheDocument();
    const key = "docker/docker-basics/what-is-docker";
    expect(useProgress.getState().lessons[key]?.status).toBe("InProgress");

    act(() => screen.getByRole("button", { name: "Mark as Completed" }).click());
    expect(await screen.findByRole("button", { name: "Completed ✓ (undo)" })).toBeInTheDocument();
    expect(useProgress.getState().lessons[key]?.status).toBe("Completed");
    expect(screen.getByRole("link", { name: "← Previous" })).toHaveAttribute("href", "/modules/git-github/git-basics/first-commit");
  });

  it("module page prerequisites aur empty tab message dikhata hai", async () => {
    renderAt("/modules/docker?level=advanced");
    expect(await screen.findByRole("heading", { level: 1, name: "Docker" })).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: "Git aur GitHub" })[0]).toBeInTheDocument();
    expect(screen.getByText(/Advanced chapters abhi likhe ja rahe hain/)).toBeInTheDocument();
  });

  it("unknown lesson pe friendly error", async () => {
    renderAt("/modules/docker/docker-basics/nope");
    expect(await screen.findByRole("alert")).toHaveTextContent("Ye lesson nahi mila");
  });
});
