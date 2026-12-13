import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { routes } from "../app/router";
import { letterOf, searchGlossary, usePractice, type GlossaryTerm } from "../lib/reference";

// Asli build output (npm run content:build) — content aur page dono saath test hote hain.
const gen = (f: string) => readFileSync(resolve(__dirname, `../../public/generated/${f}`), "utf8");

function renderAt(path: string) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      const f = url.replace(/^\/generated\//, "");
      try {
        return new Response(gen(f));
      } catch {
        return new Response("not found", { status: 404 });
      }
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

describe("reference helpers", () => {
  const terms: GlossaryTerm[] = [
    { term: ".gitignore", aka: [], definition: "Git ignore list file definition text.", modules: ["git-github"] },
    { term: "Pod", aka: [], definition: "Kubernetes ki sabse chhoti unit.", modules: ["kubernetes-helm"] },
    { term: "Azure Kubernetes Service", aka: ["AKS"], definition: "Managed Kubernetes.", modules: ["kubernetes-helm", "azure"] },
  ];
  it("letterOf leading dot ignore karta hai", () => {
    expect(letterOf(".gitignore")).toBe("G");
    expect(letterOf("3-2-1")).toBe("#");
  });
  it("searchGlossary term, aka, definition aur module pe filter", () => {
    expect(searchGlossary(terms, "aks", null).map((t) => t.term)).toEqual(["Azure Kubernetes Service"]);
    expect(searchGlossary(terms, "chhoti", null).map((t) => t.term)).toEqual(["Pod"]);
    expect(searchGlossary(terms, "", "azure").map((t) => t.term)).toEqual(["Azure Kubernetes Service"]);
  });
});

describe("glossary, interview, assignments pages", () => {
  beforeEach(() => usePractice.getState().reset());
  afterEach(() => vi.unstubAllGlobals());

  it("glossary search aur lesson link", async () => {
    renderAt("/glossary");
    const box = await screen.findByPlaceholderText(/Term dhoondho/);
    fireEvent.change(box, { target: { value: "cardinality" } });
    const term = screen.getByText("Cardinality", { selector: "dt" });
    const card = term.closest("section")!;
    expect(within(card).getByRole("link", { name: "Lesson padho →" })).toHaveAttribute(
      "href",
      "/modules/prometheus-grafana/scale-and-operations/cardinality-retention-and-long-term-storage",
    );
  });

  it("interview filter, show answer aur practice tick", async () => {
    renderAt("/interview");
    fireEvent.click(await screen.findByRole("button", { name: "Scenario-based" }));
    fireEvent.change(screen.getByRole("combobox", { name: "Module" }), { target: { value: "docker" } });
    expect(screen.getByRole("status")).toHaveTextContent("3 questions dikh rahe hain");
    const first = screen.getAllByRole("listitem")[0]!;
    fireEvent.click(within(first).getByRole("button", { name: "Answer dikhao" }));
    expect(within(first).getByText(/docker logs/)).toBeInTheDocument();
    fireEvent.click(within(first).getByRole("checkbox", { name: "Practice kiya" }));
    expect(screen.getByRole("status")).toHaveTextContent("1 practice kiye");
  });

  it("assignments module-wise checklist tick save karta hai", async () => {
    renderAt("/assignments");
    fireEvent.click(await screen.findByRole("button", { name: /^Docker/ }));
    const section = screen.getByRole("region", { name: "Docker assignments" });
    const box = within(section).getAllByRole("checkbox")[0]!;
    fireEvent.click(box);
    expect(box).toBeChecked();
    expect(Object.keys(usePractice.getState().ticks).some((k) => k.startsWith("assign/docker/"))).toBe(true);
  });
});
