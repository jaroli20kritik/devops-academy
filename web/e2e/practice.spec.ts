import { expect, test, type Page } from "@playwright/test";

const trackErrors = (page: Page) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  return errors;
};

test.describe("practice features", () => {
  test("terminal: SIMULATED label aur Git challenge poora", async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto("/terminal?mode=git");
    await expect(page.getByRole("note")).toContainText("asli terminal nahi");
    const input = page.getByLabel("Command likho aur Enter dabao");
    for (const c of ["git init -b main", "git status", "git add .", 'git commit -m "Initial EMS API"', "git log --oneline"]) {
      await input.fill(c);
      await input.press("Enter");
    }
    await expect(page.getByRole("log")).toContainText("bf6224c Initial EMS API");
    await expect(page.getByRole("status")).toContainText("Challenge poora!");
    await page.getByRole("tab", { name: "Docker" }).click();
    await expect(page.getByRole("log")).toContainText("Docker Desktop chal raha hai");
    expect(errors).toEqual([]);
  });

  test("playground: Monaco load hota hai aur explanation lines highlight karta hai", async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto("/playground?example=k8s-deployment");
    const editor = page.locator(".monaco-editor");
    await expect(editor).toBeVisible({ timeout: 15_000 });
    await expect(editor.locator(".view-lines")).toContainText("kind: Deployment");
    // Monaco sirf dikhne wali lines render karta hai; explanation click se line 30 scroll hoke dikhni chahiye.
    await page.getByRole("button", { name: /L30-39/ }).click();
    await expect(page.locator(".pg-line-highlight").first()).toBeAttached();
    await expect(editor.locator(".view-lines")).toContainText("readinessProbe");
    await expect(page.getByText("NOT EXECUTED")).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("glossary, interview aur assignments pages", async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto("/glossary");
    await page.getByPlaceholder(/Term dhoondho/).fill("readiness");
    await expect(page.locator("dt", { hasText: "Readiness probe" })).toBeVisible();

    await page.goto("/interview");
    await page.getByRole("button", { name: "Scenario-based" }).click();
    await expect(page.getByRole("status")).toContainText("33 questions");
    await page.getByRole("button", { name: "Answer dikhao" }).first().click();
    await expect(page.getByRole("button", { name: "Answer chhupao" })).toBeVisible();

    await page.goto("/assignments");
    const box = page.getByRole("checkbox").first();
    await box.check();
    await page.reload();
    await expect(page.getByRole("checkbox").first()).toBeChecked();
    expect(errors).toEqual([]);
  });

  test("glossary term site search se milta hai", async ({ page }) => {
    await page.goto("/");
    const search = page.getByPlaceholder(/Search lessons/);
    test.skip(!(await search.isVisible()), "mobile pe search box header mein chhupa hai");
    await search.fill("cardinality");
    await expect(page.getByRole("option", { name: /Glossary/ }).first()).toBeVisible();
  });
});
