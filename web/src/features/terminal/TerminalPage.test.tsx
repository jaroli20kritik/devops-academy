import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { routes } from "../../app/router";
import { manifest } from "../../test/fixtures";
import { useChallengeProgress } from "./TerminalPage";

const sets = Object.fromEntries(
  ["git", "docker", "kubectl", "linux"].map((m) => [m, readFileSync(resolve(__dirname, `../../../../content/terminal/commands/${m}.json`), "utf8")]),
);

function renderAt(path: string) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      if (url === "/generated/manifest.json") return new Response(JSON.stringify(manifest));
      const m = /^\/generated\/terminal\/(\w+)\.json$/.exec(url);
      if (m && sets[m[1]!]) return new Response(sets[m[1]!]);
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

const type = (cmd: string) => {
  const input = screen.getByLabelText("Command likho aur Enter dabao");
  fireEvent.change(input, { target: { value: cmd } });
  fireEvent.keyDown(input, { key: "Enter" });
};

describe("terminal page", () => {
  beforeEach(() => useChallengeProgress.getState().reset());
  afterEach(() => vi.unstubAllGlobals());

  it("SIMULATED label, command output, explanation aur challenge progress", async () => {
    renderAt("/terminal?mode=git");
    await screen.findByLabelText("Command likho aur Enter dabao");
    expect(screen.getAllByText("SIMULATED").length).toBeGreaterThanOrEqual(2);

    const log = screen.getByRole("log");
    type("git status");
    expect(log).toHaveTextContent("fatal: not a git repository");

    type("git init -b main");
    expect(log).toHaveTextContent("Initialized empty Git repository");
    expect(screen.getByRole("listitem", { current: "step" })).toHaveTextContent("Dekho Git ko kya dikh raha hai");

    fireEvent.click(screen.getByRole("tab", { name: "Explanation" }));
    expect(screen.getByRole("tabpanel")).toHaveTextContent(".git folder banata hai");
    expect(screen.getByRole("link", { name: /lesson mein padho/ })).toHaveAttribute("href", "/modules/git-github/git-basics/first-repository-init-add-commit");
  });

  it("poora challenge complete hota hai aur browser mein save hota hai", async () => {
    renderAt("/terminal?mode=git");
    await screen.findByLabelText("Command likho aur Enter dabao");
    for (const c of ["git init -b main", "git status", "git add .", 'git commit -m "Initial EMS API"', "git log --oneline"]) type(c);
    expect(screen.getByRole("status")).toHaveTextContent("Challenge poora!");
    expect(useChallengeProgress.getState().done["git/first-commit"]).toBe(true);
  });

  it("history (↑) aur hint", async () => {
    renderAt("/terminal?mode=linux");
    await screen.findByLabelText("Command likho aur Enter dabao");
    type("pwd");
    const input = screen.getByLabelText("Command likho aur Enter dabao");
    fireEvent.keyDown(input, { key: "ArrowUp" });
    expect(input).toHaveValue("pwd");
    fireEvent.click(screen.getByRole("button", { name: "Hint dikhao" }));
    fireEvent.click(screen.getByRole("button", { name: "cd ems" }));
    expect(input).toHaveValue("cd ems");
  });

  it("mode tabs badalte hain", async () => {
    renderAt("/terminal?mode=kubectl");
    await screen.findByLabelText("Command likho aur Enter dabao");
    expect(within(screen.getByRole("tablist", { name: "Terminal mode" })).getByRole("tab", { name: "kubectl" })).toHaveAttribute("aria-selected", "true");
    type("kubectl config current-context");
    expect(screen.getByRole("log")).toHaveTextContent("kind-ems");
  });
});
