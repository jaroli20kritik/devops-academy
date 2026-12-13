import { useProgress } from "./progress";

const key = "docker/docker-basics/what-is-docker";

describe("progress store", () => {
  beforeEach(() => useProgress.getState().reset());

  it("view karne pe InProgress", () => {
    useProgress.getState().markViewed(key, new Date("2026-12-10T05:00:00Z"));
    expect(useProgress.getState().lessons[key]).toEqual({
      status: "InProgress",
      lastViewedAt: "2026-12-10T05:00:00.000Z",
      completedAt: null,
    });
  });

  it("completed lesson dobara view karne pe Completed hi rehta hai", () => {
    useProgress.getState().setCompleted(key, true, new Date("2026-12-10T05:00:00Z"));
    useProgress.getState().markViewed(key, new Date("2026-12-11T05:00:00Z"));
    const p = useProgress.getState().lessons[key]!;
    expect(p.status).toBe("Completed");
    expect(p.completedAt).toBe("2026-12-10T05:00:00.000Z");
    expect(p.lastViewedAt).toBe("2026-12-11T05:00:00.000Z");
  });

  it("undo complete", () => {
    useProgress.getState().setCompleted(key, true);
    useProgress.getState().setCompleted(key, false);
    expect(useProgress.getState().lessons[key]).toMatchObject({ status: "InProgress", completedAt: null });
  });

  it("localStorage mein save hota hai (guest mode)", () => {
    useProgress.getState().setCompleted(key, true);
    const saved = JSON.parse(localStorage.getItem("dla-progress") ?? "{}");
    expect(saved.state.lessons[key].status).toBe("Completed");
  });
});
