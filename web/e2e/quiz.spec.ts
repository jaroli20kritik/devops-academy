import { expect, test } from "@playwright/test";

test.describe("quiz engine", () => {
  test("Docker basics quiz: answer, explanation, result aur saved score", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto("/quiz/docker/docker-basics");
    await expect(page.getByRole("heading", { level: 1, name: /Quiz:/ })).toBeVisible();
    await page.getByRole("button", { name: /^Beginner/ }).click();
    await page.getByRole("button", { name: "Quiz start karo" }).click();

    const total = Number((await page.getByText(/Question 1 \/ \d+/).innerText()).split("/")[1]);
    for (let i = 0; i < total; i++) {
      await page.getByRole("radio").first().click();
      await expect(page.getByRole("status")).toContainText(/Sahi!|Galat/);
      await page.getByRole("button", { name: i + 1 === total ? "Result dekho" : "Next question →" }).click();
    }
    await expect(page.getByLabel(new RegExp(`Score \\d+ out of ${total}`))).toBeVisible();

    const saved = await page.evaluate(() => localStorage.getItem("dla-quiz-scores"));
    expect(saved).toContain("docker/docker-basics");

    await page.goto("/quiz");
    await expect(page.getByRole("link", { name: /Best \d+%/ }).first()).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("lesson page se chapter quiz link", async ({ page }) => {
    await page.goto("/modules/docker");
    await page.getByRole("link", { name: /^Quiz \(\d+ Q\)$/ }).first().click();
    await expect(page).toHaveURL(/\/quiz\/docker\//);
    await expect(page.getByRole("button", { name: "Quiz start karo" })).toBeVisible();
  });

  test("har quiz file load hoti hai aur 4 options wale questions deti hai", async ({ request }) => {
    const manifest = await (await request.get("/generated/manifest.json")).json();
    let checked = 0;
    for (const m of manifest.modules)
      for (const c of m.chapters) {
        if (!c.quizQuestionCount) continue;
        const res = await request.get(`/generated/quizzes/${m.slug}/${c.slug}.json`);
        expect(res.ok(), `${m.slug}/${c.slug}`).toBeTruthy();
        const quiz = await res.json();
        expect(quiz.questions).toHaveLength(c.quizQuestionCount);
        for (const q of quiz.questions) expect(q.options).toHaveLength(4);
        checked++;
      }
    expect(checked).toBeGreaterThan(60);
  });
});
