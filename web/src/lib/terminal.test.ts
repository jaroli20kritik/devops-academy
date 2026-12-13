import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { helpText, normalize, prepareSet, replayChallenges, runCommand } from "./terminal";

const load = (mode: string) => prepareSet(JSON.parse(readFileSync(resolve(__dirname, `../../../content/terminal/commands/${mode}.json`), "utf8")));

describe("terminal engine", () => {
  const git = load("git");

  it("normalize extra spaces hatata hai", () => {
    expect(normalize("  git   status  ")).toBe("git status");
  });

  it("state ke hisaab se variant chunta hai aur galat state pe asli error deta hai", () => {
    let r = runCommand(git, [], "git status");
    expect(r).toMatchObject({ kind: "command", ok: false, output: expect.stringContaining("not a git repository") });

    r = runCommand(git, r.state, "git init -b main");
    expect(r).toMatchObject({ kind: "command", commandId: "git-init", ok: true });
    expect(r.state).toEqual(expect.arrayContaining(["repo", "untracked"]));

    r = runCommand(git, r.state, "git   status");
    expect(r).toMatchObject({ commandId: "git-status-untracked", ok: true });

    r = runCommand(git, r.state, 'git commit -m "Initial EMS API"');
    expect(r).toMatchObject({ commandId: "git-commit-untracked" });

    r = runCommand(git, r.state, "git add .");
    r = runCommand(git, r.state, 'git commit -m "Pehla commit"');
    expect(r).toMatchObject({ commandId: "git-commit-first", ok: true });
    if (r.kind === "command") expect(r.output).toContain("] Pehla commit"); // $1 capture
  });

  it("{branch} var current branch se bharta hai", () => {
    let st = runCommand(git, [], "git init").state;
    st = runCommand(git, st, "git add .").state;
    st = runCommand(git, st, 'git commit -m "a"').state;
    expect(runCommand(git, st, "git status")).toMatchObject({ output: expect.stringContaining("On branch main") });
    st = runCommand(git, st, "git switch -c feature/salary").state;
    expect(runCommand(git, st, "git status")).toMatchObject({ output: expect.stringContaining("On branch feature/salary") });
  });

  it("built-ins aur unknown commands", () => {
    expect(runCommand(git, [], "")).toMatchObject({ kind: "empty" });
    expect(runCommand(git, [], "clear")).toMatchObject({ kind: "clear" });
    expect(runCommand(git, [], "help")).toMatchObject({ kind: "help", output: expect.stringContaining("git init -b main") });
    expect(runCommand(git, [], "docker ps")).toMatchObject({ kind: "unknown", output: expect.stringContaining('"docker" mode') });
    const r = runCommand(git, [], "git rebase -i HEAD~3");
    expect(r).toMatchObject({ kind: "unknown", output: expect.stringContaining("simulator mein nahi") });
    expect(helpText(git)).toContain("SIMULATED");
  });

  it.each(["git", "docker", "kubectl", "linux"])("%s ke saare challenges hints se poore hote hain", (mode) => {
    expect(replayChallenges(load(mode))).toEqual([]);
  });
});
