import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { routes } from "../../app/router";
import type { CodeEditorProps } from "./CodeEditor";

// jsdom mein Monaco nahi chalta; asli editor Playwright test mein check hota hai.
vi.mock("./CodeEditor", () => ({
  default: ({ value, onChange, highlight }: CodeEditorProps) => (
    <div>
      <textarea aria-label="code" value={value} onChange={(e) => onChange(e.target.value)} />
      <output aria-label="highlight">{highlight ? highlight.join("-") : "none"}</output>
    </div>
  ),
}));

const gen = (f: string) => readFileSync(resolve(__dirname, `../../../public/generated/${f}`), "utf8");

function renderAt(path: string) {
  vi.stubGlobal("fetch", vi.fn(async (url: string) => new Response(gen(url.replace(/^\/generated\//, "")))));
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
}

describe("playground page", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("NOT EXECUTED label, explanation highlight, edit + reset, exercises", async () => {
    renderAt("/playground?example=dockerfile-multistage");
    expect(await screen.findByRole("heading", { level: 2, name: "Multi-stage Dockerfile (.NET 10)" })).toBeInTheDocument();
    expect(screen.getByText("NOT EXECUTED")).toBeInTheDocument();
    expect(document.body).toHaveTextContent("Check: Not built");

    const code = await screen.findByLabelText("code");
    fireEvent.click(screen.getByRole("button", { name: /L4-5/ }));
    expect(screen.getByLabelText("highlight")).toHaveTextContent("4-5");

    fireEvent.change(code, { target: { value: "FROM scratch" } });
    expect(screen.getByText("(edited)")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Reset" }));
    expect((code as HTMLTextAreaElement).value).toContain("mcr.microsoft.com/dotnet/sdk:10.0");

    fireEvent.click(screen.getByRole("button", { name: "Solution" }));
    expect(screen.getByText(/\.vs\//)).toBeInTheDocument();
  });

  it("recorded output ko RECORDED aur written ko EXPECTED dikhata hai", async () => {
    renderAt("/playground?example=bash-health-check");
    expect(await screen.findByText("RECORDED")).toBeInTheDocument();
    expect(screen.getByText(/Failed checks: 1/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /xUnit: salary calculation test/ }));
    expect(await screen.findByText("EXPECTED — NOT RUN")).toBeInTheDocument();
  });
});
