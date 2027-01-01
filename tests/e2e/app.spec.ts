import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const SIZES = [
  { name: "small laptop", width: 1366, height: 650 },
  { name: "720p", width: 1280, height: 720 },
  { name: "laptop", width: 1440, height: 900 },
  { name: "full HD", width: 1920, height: 1080 },
  { name: "phone", width: 390, height: 844 },
];
const film = (page: Page) => page.locator(".film canvas");
/** Share of the film's pixels brighter than the unlit skeleton. */
const lit = (page: Page) =>
  film(page).evaluate((c: HTMLCanvasElement) => {
    const copy = document.createElement("canvas");
    copy.width = c.width;
    copy.height = c.height;
    const g = copy.getContext("2d")!;
    g.drawImage(c, 0, 0);
    const { data } = g.getImageData(0, 0, c.width, c.height);
    let n = 0;
    for (let i = 0; i < data.length; i += 4) if (data[i]! > 110) n++;
    return n / (data.length / 4);
  });

test.describe("the example log", () => {
  test.beforeEach(({ page }) => page.clock.setFixedTime(new Date("2026-12-30T12:00:00Z")));
  for (const size of SIZES)
    test(`fits a ${size.name}`, async ({ page }) => {
      await page.setViewportSize(size);
      await page.goto("/");
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(
        "Your hips haven't had a strong set for six weeks.",
      );
      await expect(page.locator(".mark")).toHaveCount(3);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(size.width);
      const boxes = await page.locator(".film .mark span, .film .stamp, .film .lead").evaluateAll((all) =>
        all.map((e) => {
          const { left, right, top, bottom } = e.getBoundingClientRect();
          return { left, right, top, bottom };
        }),
      );
      for (const [i, a] of boxes.entries())
        for (const b of boxes.slice(i + 1))
          expect(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top, "labels apart").toBe(
            true,
          );
      const header = (await page.locator("header").boundingBox())!;
      expect(header.height, "the header stays on one line").toBeLessThan(60);
      if (size.width > 1000) {
        const heading = await page.getByRole("heading", { level: 2 }).boundingBox();
        expect(heading!.y + heading!.height).toBeLessThan(size.height);
      }
    });

  test("draws a skeleton whose spine is lit", async ({ page }) => {
    await page.goto("/");
    await expect.poll(() => lit(page)).toBeGreaterThan(0);
    await page.waitForTimeout(900);
    const today = await lit(page);
    await page.getByRole("button", { name: "Nov 2025" }).click();
    await page.waitForTimeout(900);
    expect(today).toBeGreaterThan(1.5 * (await lit(page)));
    await page.getByRole("button", { name: "Now" }).click();
    await expect(film(page)).toHaveAttribute("aria-label", /lower spine 3\.9× walking, hips 1\.6× walking/);
    const bars = page.getByRole("button", { name: "Nov 2026" }).locator(".month-bar");
    await expect(bars).toHaveText(["5.2×", "2.1×", "1.6×"]);
    await expect(bars.nth(1)).toHaveClass(/strong/);
  });

  test("opens a bone in place, ranks the lifts, and brings the film closer", async ({ page }) => {
    await page.goto("/");
    const row = page.locator(".bone-row", { hasText: "Hips" });
    await row.click();
    await expect(row).toHaveAttribute("aria-expanded", "true");
    await expect(page.locator(".lift-name").first()).toContainText("Bent Over Row");
    const press = page.locator(".lifts li", { hasText: "Leg Press" });
    await expect(press).toContainText("1.2×");
    await expect(press.getByRole("link", { name: "studied" })).toHaveAttribute("href", /pubmed/);
    await page.getByRole("button", { name: "Whole skeleton" }).click();
    await expect(row).toHaveAttribute("aria-expanded", "false");
  });

  test("says what happened when Hevy wasn't connected", async ({ page }) => {
    await page.goto("/?sign-in=declined");
    await expect(page.getByRole("alert")).toContainText("access was declined");
    expect(new URL(page.url()).search).toBe("");
  });

  test("goes back to any month", async ({ page }) => {
    await page.goto("/");
    const months = page.getByRole("group", { name: "Months" }).getByRole("button");
    await months.nth(1).click();
    await expect(months.nth(1)).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      /^Your hips had never got past \d\.\d× the force of walking by then\.$/,
    );
    await expect(page.locator(".bone-row").first()).toContainText("None by then");
    await expect(page.locator(".change")).toHaveCount(0);
  });

  for (const timezoneId of ["Pacific/Honolulu", "Asia/Tokyo"])
    test.describe(`in ${timezoneId}`, () => {
      test.use({ timezoneId });
      test("a month is the one of the calendar", async ({ page }) => {
        await page.goto("/");
        await page.getByRole("button", { name: "Dec 2025" }).click();
        await expect(page.locator(".stamp")).toHaveText("December 2025");
      });
    });

  test("passes the accessibility rules, closed and open", async ({ page }) => {
    await page.goto("/");
    await page.waitForSelector(".mark");
    for (const open of [false, true]) {
      if (open) await page.locator(".bone-row").first().click();
      const { violations } = await new AxeBuilder({ page }).analyze();
      expect(violations.map((v) => [v.id, v.nodes.map((n) => n.html.slice(0, 90))])).toEqual([]);
    }
    for (const path of ["/method.html", "/privacy.html"]) {
      await page.goto(path);
      expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => v.id)).toEqual([]);
    }
  });
});

test.describe("a connected account", () => {
  const today = Date.now();
  const workout = (ago: number, title: string, id: string, name: string, kg: number) => ({
    id: `w${ago}`,
    title,
    start_time: new Date(today - ago * 86_400_000).toISOString(),
    exercises: [
      {
        title: name,
        exercise_template_id: id,
        sets: Array.from({ length: 3 }, () => ({ type: "normal", weight_kg: kg, reps: 5 })),
      },
    ],
  });
  const log = [
    workout(2, "Upper", "79D0BB3A", "Bench Press (Barbell)", 60),
    ...Array.from({ length: 11 }, (_, i) => workout(30 + i, "Lower", "D04AC939", "Squat (Barbell)", 120)),
  ];

  /** The nth workout back of a long history: six lifts, twenty-four sets, three times a week. */
  const long = (n: number) => ({
    ...workout(n * 2.34, "Upper", "", "", 0),
    id: `long${n}`,
    exercises: ["79D0BB3A", "7B8D84E8", "6A6C31A5", "0393F233", "37FCC2BB", "422B08F1"].map((id) => ({
      title: `Lift ${id}`,
      exercise_template_id: id,
      sets: Array.from({ length: 4 }, () => ({ type: "normal", weight_kg: 40, reps: 10 })),
    })),
  });

  async function connect(
    page: Page,
    over: Partial<{
      failAfter: number;
      cut: boolean;
      limited: number;
      refusal: string;
      empty: boolean;
      noRoutine: boolean;
      only: object[];
      years: number;
    }> = {},
  ) {
    const saved: unknown[] = [];
    let connected = true;
    await page.route("**/api/session", (r) =>
      r.fulfill({
        json: connected
          ? { connected, signIn: true, username: "ana", until: today + 3.6e6 }
          : { connected, signIn: true },
      }),
    );
    await page.route("**/auth/logout", (r) => ((connected = false), r.fulfill({ json: { connected } })));
    let cut = false;
    let refused = 0;
    await page.route("**/api/hevy/**", async (r) => {
      const url = new URL(r.request().url());
      const n = Number(url.searchParams.get("page"));
      if (r.request().method() === "POST") {
        saved.push(r.request().postDataJSON());
        return r.fulfill(over.refusal ? { status: 403, json: { error: over.refusal } } : { status: 201, json: {} });
      }
      if (url.pathname.endsWith("/workouts")) {
        if (over.empty) return r.fulfill({ json: { page: 1, page_count: 0, workouts: [] } });
        if (n === 2 && refused < (over.limited ?? 0)) {
          refused++;
          return r.fulfill({ status: 429, json: {} });
        }
        if (over.cut && n === 2 && !cut) {
          cut = true;
          return r.fulfill({ status: 200, contentType: "application/json", body: '{"page":2,"wor' });
        }
        if (over.failAfter && n > over.failAfter) return r.fulfill({ status: 404, json: {} });
        if (over.years) {
          const pages = Math.round((over.years * 156) / 10);
          const list = Array.from({ length: 10 }, (_, i) => long((n - 1) * 10 + i));
          return r.fulfill({ json: { page: n, page_count: pages, workouts: list } });
        }
        return r.fulfill({
          json: { page: n, page_count: 2, workouts: (over.only ?? log).slice((n - 1) * 10, n * 10) },
        });
      }
      if (url.pathname.endsWith("/events"))
        return r.fulfill({ json: { page: 1, page_count: 1, events: [{ type: "deleted", id: "w2" }] } });
      if (url.pathname.endsWith("/user/info")) return r.fulfill({ json: { data: { weight_unit: "kg" } } });
      if (url.pathname.endsWith("/routines"))
        return r.fulfill({
          json: {
            page: 1,
            page_count: 1,
            routines: [
              !over.noRoutine && {
                id: "u",
                title: "Lower",
                folder_id: null,
                exercises: [
                  {
                    title: "Bench Press (Barbell)",
                    exercise_template_id: "79D0BB3A",
                    sets: [{ type: "normal", weight_kg: 60, reps: 5 }],
                  },
                ],
              },
            ].filter(Boolean),
          },
        });
      return r.fulfill({ json: { page: 1, page_count: 1, exercise_templates: [] } });
    });
    await page.goto("/");
    return saved;
  }

  test("asks for a body weight once, reads the history and says what is quiet", async ({ page }) => {
    await connect(page);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("What do you weigh?");
    const show = page.getByRole("button", { name: "Show my X-ray" });
    await page.getByLabel("Body weight in kilograms").fill("8");
    await expect(show).toBeDisabled();
    await page.getByLabel("Body weight in kilograms").fill("80");
    await show.click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Your hips haven't had a strong set for four weeks.",
    );
    await expect(page.getByText("ana, 80 kg")).toBeVisible();
    await page.getByRole("button", { name: "Change your body weight" }).click();
    await expect(page.getByLabel("Body weight in kilograms")).toHaveValue("80");
    await expect(page.getByLabel("Body weight in kilograms")).toBeFocused();
    await page.getByRole("button", { name: "Cancel" }).click();
    await expect(page.locator(".bone")).toHaveCount(3);
    await page.getByRole("button", { name: "Change your body weight" }).click();
    await page.getByLabel("Body weight in kilograms").fill("95");
    await page.getByRole("button", { name: "Show my X-ray" }).click();
    await expect(page.getByText("ana, 95 kg")).toBeVisible();
    await page.getByRole("button", { name: "Change your body weight" }).click();
    await page.getByLabel("Body weight in kilograms").fill("80");
    await page.getByLabel("Body weight in kilograms").press("Enter");
    await page.reload();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Your hips haven't had a strong set for four weeks.",
    );
  });

  test("shows a copy of the routine, then saves it only when asked", async ({ page }) => {
    const saved = await connect(page);
    await page.getByLabel("Body weight in kilograms").fill("80");
    await page.getByRole("button", { name: "Show my X-ray" }).click();
    await page.getByRole("button", { name: "Put it in a new routine" }).click();
    await expect(page.locator(".preview li")).toHaveText([
      /Squat \(Barbell\), 3 × 5 at/,
      "Bench Press (Barbell), 1 set",
    ]);
    expect(saved).toHaveLength(0);
    await page.getByRole("button", { name: "Save this copy to Hevy" }).click();
    await expect(page.getByRole("status")).toHaveText(
      "Saved to your Hevy routines as Lower · Bone Deep. Everything you had is unchanged. See it in Hevy",
    );
    await expect(page.getByRole("link", { name: "See it in Hevy" })).toHaveAttribute(
      "href",
      "https://hevy.com/routines",
    );
    expect(saved).toMatchObject([
      {
        routine: {
          title: "Lower · Bone Deep",
          exercises: [{ exercise_template_id: "D04AC939" }, { exercise_template_id: "79D0BB3A" }],
        },
      },
    ]);
  });

  test("keeps a workout with a long name inside a phone", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    const title = "Lower body and a bit of everything else on a Wednesday evening";
    await connect(page, {
      noRoutine: true,
      only: [30, 33, 36].map((ago) => workout(ago, title, "D04AC939", "Squat (Barbell)", 120)),
    });
    await page.getByLabel("Body weight in kilograms").fill("80");
    await page.getByRole("button", { name: "Show my X-ray" }).click();
    await page.getByRole("button", { name: "Put it in a new routine" }).click();
    await expect(page.locator(".preview li").first()).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  });

  test("starts from the last workout when the account has no routine", async ({ page }) => {
    const saved = await connect(page, { noRoutine: true });
    await page.getByLabel("Body weight in kilograms").fill("80");
    await page.getByRole("button", { name: "Show my X-ray" }).click();
    await page.getByRole("button", { name: "Put it in a new routine" }).click();
    await expect(page.getByLabel("Copy of").locator("option")).toHaveText([/^Lower, your workout of \d+ \w+$/]);
    await expect(page.locator(".preview li")).toHaveText([/Squat/]);
    await page.getByRole("button", { name: "Save this copy to Hevy" }).click();
    await expect(page.getByRole("status")).toContainText("Lower · Bone Deep");
    expect(saved).toHaveLength(1);
  });

  test("gives jumps a routine of their own when nothing in the log reaches the legs", async ({ page }) => {
    const saved = await connect(page, {
      only: [2, 5, 9].map((ago) => workout(ago, "Chest", "79D0BB3A", "Bench Press (Barbell)", 60)),
    });
    await page.getByLabel("Body weight in kilograms").fill("80");
    await page.getByRole("button", { name: "Show my X-ray" }).click();
    await expect(page.getByRole("heading", { level: 2 })).toHaveText("Add 3 sets of 5 Box Jumps on a day of its own");
    await page.getByRole("button", { name: "Put it in a new routine" }).click();
    await expect(page.locator(".preview li")).toHaveText(["Box Jump, 3 × 5"]);
    await page.getByRole("button", { name: "Save this copy to Hevy" }).click();
    await expect(page.getByRole("status")).toContainText("Jumps · Bone Deep");
    expect(saved).toHaveLength(1);
  });

  test("tells a strong lifter what the bar doesn't", async ({ page }) => {
    await connect(page, {
      only: [
        workout(1, "Pull", "55E6546F", "Bent Over Row (Barbell)", 80),
        workout(3, "Legs", "C7973E0E", "Leg Press (Machine)", 180),
        workout(5, "Legs", "D04AC939", "Squat (Barbell)", 140),
      ],
    });
    await page.getByLabel("Body weight in kilograms").fill("80");
    await page.getByRole("button", { name: "Show my X-ray" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      /^Your \d+ kg .+ loads your hips more than your 180 kg Leg Press\.$/,
    );
    await expect(page.locator(".right")).toContainText(
      "Your spine and hips have both had a strong set in the last two weeks.",
    );
    await expect(page.locator(".change")).toHaveCount(0);
    await expect(page.locator(".right")).toContainText(
      "calculated from levers, which tend to come out low. The second was measured.",
    );
    await expect(page.locator(".right")).toContainText(/Next to go quiet: your hips, on \d+ \w+, unless they get/);
  });

  test("names the lift of each figure, and keeps a deadlift of the 2nd of December in December", async ({ page }) => {
    await page.clock.setFixedTime(new Date("2027-01-01T12:00:00Z"));
    const at = (date: string, name: string, id: string, kg: number) => ({
      ...workout(1, "Pull", id, name, kg),
      id: date,
      start_time: `${date}T17:00:00Z`,
    });
    await connect(page, {
      only: [
        at("2026-12-31", "T Bar Row", "08A2974E", 40),
        at("2026-12-30", "Bench Press (Barbell)", "79D0BB3A", 60),
        at("2026-12-02", "Deadlift (Barbell)", "C6272009", 160),
        at("2026-11-10", "Bench Press (Barbell)", "79D0BB3A", 60),
      ],
    });
    await page.getByLabel("Body weight in kilograms").fill("80");
    await page.getByRole("button", { name: "Show my X-ray" }).click();
    const spine = page.locator(".bone-row", { hasText: "Lower spine" });
    await expect(spine.locator("> span").nth(1)).toContainText("T Bar Row");
    await expect(spine.locator("> span").nth(2)).toContainText(/^Yesterday\s*T Bar Row, \d\.\d×/);
    const bar = (name: RegExp) => page.getByRole("button", { name }).locator(".month-bar").first();
    await expect(bar(/^Dec/)).toHaveText("8.9×");
    await expect(bar(/^Nov/)).toHaveText("–");
    await page.getByRole("button", { name: "Dec 2026", exact: true }).click();
    await expect(spine.locator("> span").nth(1)).toContainText("Deadlift (Barbell)");
  });

  test("waits for Hevy's limit on requests, and says so", async ({ page }) => {
    await connect(page, { limited: 2 });
    await page.getByLabel("Body weight in kilograms").fill("80");
    await page.getByRole("button", { name: "Show my X-ray" }).click();
    await expect(page.getByRole("status")).toContainText("The rest of your history follows by itself");
    await expect(page.getByRole("status")).toHaveCount(0, { timeout: 10_000 });
    await expect(page.getByRole("alert")).toHaveCount(0);
  });

  test("reads ten years of training, shows the latest at once, and keeps it for the next visit", async ({ page }) => {
    // Without a graphics card, a runner draws every frame itself.
    test.setTimeout(60_000);
    await page.addInitScript(() => localStorage.setItem("bone-deep.body", "80"));
    await connect(page, { years: 10 });
    await expect(page.locator(".mark")).toHaveCount(3);
    // The kept log tells when the reading is over.
    await expect
      .poll(() => page.evaluate(() => localStorage.getItem("bone-deep.who")), { timeout: 45_000 })
      .toBe("ana");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Nothing in this log has loaded your hips.");
    let asked = 0;
    page.on("request", (r) => (asked += /\/hevy\/workouts\?/.test(r.url()) ? 1 : 0));
    await page.reload();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Nothing in this log has loaded your hips.", {
      timeout: 5000,
    });
    expect(asked).toBe(0);
  });

  test("welcomes an account without workouts, and opens the example", async ({ page }) => {
    await connect(page, { empty: true });
    await expect(page.locator(".mark")).toHaveCount(0);
    await page.getByLabel("Body weight in kilograms").fill("80");
    await page.getByRole("button", { name: "Show my X-ray" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toContainText("No workouts yet");
    await expect(page.locator(".bone, .mark, .strip button")).toHaveCount(0);
    await page.getByRole("button", { name: "Open the example log" }).click();
    await expect(page.locator(".mark")).toHaveCount(3);
  });

  for (const [refusal, said] of [
    ["routine-limit-exceeded", "Hevy's free plan holds four routines"],
    ["insufficient-scope", "Hevy didn't save it. Your routines are as they were."],
  ] as const)
    test(`says why nothing was saved, when Hevy answers ${refusal}`, async ({ page }) => {
      await connect(page, { refusal });
      await page.getByLabel("Body weight in kilograms").fill("80");
      await page.getByRole("button", { name: "Show my X-ray" }).click();
      await page.getByRole("button", { name: "Put it in a new routine" }).click();
      await page.getByRole("button", { name: "Save this copy to Hevy" }).click();
      await expect(page.getByRole("alert")).toContainText(said);
    });

  test("asks again when an answer is cut off on the way", async ({ page }) => {
    await connect(page, { cut: true });
    await expect.poll(() => page.evaluate(() => Object.values(localStorage).join())).toContain("ana");
    await expect(page.getByRole("alert")).toHaveCount(0);
  });

  test("keeps what it has read when Hevy stops answering, and offers to try again", async ({ page }) => {
    await connect(page, { failAfter: 1 });
    await page.getByLabel("Body weight in kilograms").fill("80");
    await page.getByRole("button", { name: "Show my X-ray" }).click();
    await expect(page.getByRole("alert")).toContainText("Hevy stopped answering");
    await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
  });

  test("forgets everything on Disconnect", async ({ page }) => {
    await connect(page);
    await page.getByLabel("Body weight in kilograms").fill("80");
    await page.getByRole("button", { name: "Show my X-ray" }).click();
    await expect(page.locator(".mark")).toHaveCount(3);
    await page.getByRole("button", { name: "Disconnect" }).click();
    await expect(page.getByText("Example log", { exact: true })).toBeVisible();
    expect(await page.evaluate(() => Object.keys(localStorage))).toEqual([]);
    const kept = await page.evaluate(
      () =>
        new Promise((done) => {
          const r = indexedDB.open("bone-deep");
          r.onsuccess = () => {
            const count = r.result.transaction("kept").objectStore("kept").count();
            count.onsuccess = () => done(count.result);
          };
        }),
    );
    expect(kept).toBe(0);
  });
});
