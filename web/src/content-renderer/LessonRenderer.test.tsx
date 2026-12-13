import { render, screen, within } from "@testing-library/react";
import { headingsOf, LessonRenderer } from "./LessonRenderer";
import { parseTerminal, TerminalBlock } from "./blocks";

const fence = "```";

const md = [
  "## 1. What is it?",
  "",
  "Docker **ek platform** hai.",
  "",
  `${fence}terminal`,
  "$ docker ps",
  "CONTAINER ID   IMAGE",
  fence,
  "",
  `${fence}terminal`,
  "$ docker version",
  fence,
  "",
  "## 5. Normal-life example",
  "",
  `${fence}analogy`,
  "Ghar shift karna → Docker",
  "Sealed box → Image",
  fence,
  "",
  "## 12. Common errors and solutions",
  "",
  `${fence}callout-mistake`,
  'Error: "port is already allocated"',
  "Kyun: port busy hai.",
  "Solution: `-p 8081:80` use karo.",
  fence,
  "",
  `${fence}dockerfile`,
  "## ye heading nahi hai",
  "FROM nginx",
  fence,
].join("\n");

describe("LessonRenderer", () => {
  it("section headings ko id deta hai", () => {
    render(<LessonRenderer markdown={md} />);
    expect(screen.getByRole("heading", { name: "1. What is it?" })).toHaveAttribute("id", "section-1");
    expect(screen.getByRole("heading", { name: "12. Common errors and solutions" })).toHaveAttribute("id", "section-12");
  });

  it("terminal block pe SIMULATED badge aur command highlight", () => {
    render(<LessonRenderer markdown={md} />);
    expect(screen.getByText("SIMULATED OUTPUT")).toBeInTheDocument();
    expect(screen.getByText("$ docker ps")).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Copy command" })).toHaveLength(2);
  });

  it("sirf command wale block pe SIMULATED nahi, COMMAND badge", () => {
    render(<LessonRenderer markdown={md} />);
    expect(screen.getAllByText("SIMULATED OUTPUT")).toHaveLength(1);
    expect(screen.getByText("COMMAND")).toBeInTheDocument();
  });

  it("analogy block table banta hai", () => {
    render(<LessonRenderer markdown={md} />);
    const table = screen.getByRole("table");
    expect(within(table).getByRole("columnheader", { name: "Ghar shift karna" })).toBeInTheDocument();
    expect(within(table).getByRole("cell", { name: "Image" })).toBeInTheDocument();
  });

  it("callout-mistake mein labels aur inline code", () => {
    render(<LessonRenderer markdown={md} />);
    expect(screen.getByText("Solution:")).toBeInTheDocument();
    expect(screen.getByText("-p 8081:80").tagName).toBe("CODE");
  });

  it("normal code block language label ke saath, aur uske andar ka ## heading nahi banta", () => {
    render(<LessonRenderer markdown={md} />);
    expect(screen.getByText("dockerfile")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "ye heading nahi hai" })).toBeNull();
  });
});

describe("TerminalBlock recorded output", () => {
  it("#! recorded line RECORDED badge deti hai aur khud nahi dikhti", () => {
    render(<TerminalBlock code={"#! recorded: git 2.43.0, Linux\n$ git status\nOn branch main"} />);
    expect(screen.getByText("RECORDED OUTPUT")).toBeInTheDocument();
    expect(screen.queryByText("SIMULATED OUTPUT")).not.toBeInTheDocument();
    expect(screen.queryByText(/#! recorded/)).not.toBeInTheDocument();
    expect(screen.getByText(/git 2.43.0, Linux/)).toBeInTheDocument();
  });

  it("parseTerminal bina marker ke recorded null deta hai", () => {
    expect(parseTerminal("$ ls\nfile").recorded).toBeNull();
  });
});

describe("headingsOf", () => {
  it("TOC ke liye sirf asli ## headings", () => {
    expect(headingsOf(md)).toEqual([
      { id: "section-1", text: "1. What is it?" },
      { id: "section-5", text: "5. Normal-life example" },
      { id: "section-12", text: "12. Common errors and solutions" },
    ]);
  });
});
