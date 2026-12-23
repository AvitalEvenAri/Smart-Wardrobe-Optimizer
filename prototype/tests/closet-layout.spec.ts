import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";

test.use({ serviceWorkers: "block", isMobile: true, hasTouch: true });
async function setup(page: Page, lang: string) {
  test.setTimeout(90000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const origin = "http://localhost:4310";
  const shell = readFileSync("dist/live/index.html", "utf8").replace(
    "<html ",
    "<html data-live ",
  );
  const item = {
    id: "a1",
    name: "Denim",
    category: "Top",
    color: "Blue",
    status: "available",
  };
  const state = { filled: false, errors, origin };
  await page.addInitScript((language) => {
    localStorage.setItem("lang", language);
    Object.defineProperty(navigator, "standalone", { value: true });
  }, lang);
  await page.route(/^https?:/, (route) => {
    const url = new URL(route.request().url());
    if (url.origin === origin) {
      if (url.pathname === "/")
        return route.fulfill({ contentType: "text/html", body: shell });
      if (/^\/assets\/[\w.-]+$/.test(url.pathname))
        return route.fulfill({ path: "dist/live" + url.pathname });
      if (url.pathname === "/api/v1/me")
        return route.fulfill({ json: { id: "local" } });
      if (
        url.pathname === "/api/v1/style/profile" ||
        url.pathname === "/api/v1/travel"
      )
        return route.fulfill({ contentType: "application/json", body: "null" });
      if (url.pathname === "/api/v1/style/recommend")
        return route.fulfill({
          json: { recommendations: [], looks: [], plans: [], history: [] },
        });
      if (url.pathname === "/api/v1/inspiration")
        return route.fulfill({ json: [] });
      if (url.pathname === "/api/v1/items")
        return route.fulfill({
          json: state.filled
            ? [
                item,
                {
                  ...item,
                  id: "b2",
                  name: "VeryLongItemName".repeat(4),
                  status: "laundry",
                },
              ]
            : [],
        });
    }
    errors.push(url.pathname);
    return route.abort();
  });
  return state;
}
for (const lang of ["he", "en"]) {
  test("Signed-in closet layout · " + lang, async ({ page }) => {
    const state = await setup(page, lang);
    const { origin, errors } = state;
    const issues: string[] = [];
    for (const full of [false, true]) {
      state.filled = full;
      await page.goto(origin);
      await page
        .locator(full ? ".card" : ".blank")
        .first()
        .waitFor();
      await expect(page.locator("html")).toHaveAttribute("lang", lang);
      await expect(page.locator(".decoration .product")).toHaveCount(3);
      await expect(page.locator("#cutout")).toHaveCount(1);
      if (full) {
        await page
          .getByRole("button", {
            name: lang === "he" ? "מצב תצוגה" : "Change theme",
          })
          .click();
        await expect(page.locator(".closetSummary p")).toContainText(
          lang === "he" ? "אחד זמין" : "1 available",
        );
      }
      await page.evaluate(() => document.fonts.ready);
      for (const width of [
        393, 320, 360, 361, 375, 390, 414, 430, 600, 740, 741, 768, 1024, 1050,
        1051, 1366,
      ]) {
        await page.setViewportSize({ width, height: 852 });
        const conflicts = await page.evaluate(() => {
          const failures: string[] = [];
          const elements = (selector: string) =>
            Array.from(document.querySelectorAll<HTMLElement>(selector)).filter(
              (el) => el.offsetWidth,
            );
          const intersects = (a: DOMRect, b: DOMRect) =>
            Math.min(a.right, b.right) > Math.max(a.left, b.left) &&
            Math.min(a.bottom, b.bottom) > Math.max(a.top, b.top);
          const labels = elements(
            ".welcome h1,.welcome p,.welcome .actions > *",
          );
          for (const piece of elements(".decoration .product")) {
            for (const label of labels)
              if (
                intersects(
                  piece.getBoundingClientRect(),
                  label.getBoundingClientRect(),
                )
              )
                failures.push("garment overlaps " + label.tagName);
          }
          if (innerWidth > 360 && elements(".decoration .product").length !== 3)
            failures.push("missing garments");
          if (document.documentElement.scrollWidth > innerWidth + 1)
            failures.push("page overflow");
          for (const control of elements(
            ".bar button,.welcome .actions > *,.shortcuts button,.filters > *",
          )) {
            const box = control.getBoundingClientRect();
            if (
              box.left < -1 ||
              box.right > innerWidth + 1 ||
              control.scrollWidth > control.clientWidth + 1
            )
              failures.push("overflow " + control.className);
            if (box.height < 43.9) failures.push("short " + control.className);
            if (
              box.top >= 0 &&
              box.bottom < innerHeight &&
              !control.contains(
                document.elementFromPoint(
                  box.x + box.width / 2,
                  box.y + box.height / 2,
                ),
              )
            )
              failures.push("blocked " + control.className);
          }
          return [...new Set(failures)];
        });
        if (conflicts.length)
          issues.push([width, full, ...conflicts].join(" "));
        if (process.env.QA_SHOTS && [393, 320, 768, 1366].includes(width))
          await page.screenshot({
            path:
              process.env.QA_SHOTS +
              "/" +
              lang +
              "-" +
              width +
              "-" +
              full +
              ".png",
          });
      }
    }
    expect([...errors, ...issues]).toEqual([]);
  });

  test(
    "Studio date fields, inspiration and single selection · " + lang,
    async ({ page }) => {
      const { origin, errors } = await setup(page, lang);
      const he = lang === "he";
      await page.setViewportSize({ width: 393, height: 852 });
      await page.goto(origin);
      await page
        .getByRole("button", {
          name: he ? "סטיילינג אישי" : "Style studio",
          exact: true,
        })
        .click();
      await page.locator(".profilePrompt").waitFor();
      const nav = page.locator(".studio .personalNav");
      async function check(view: string) {
        for (const width of [393, 320, 375, 430, 740, 761, 820, 1280]) {
          await page.setViewportSize({ width, height: 852 });
          await page.evaluate(() => document.fonts.ready);
          const issues = await page.evaluate(() => {
            const problems: string[] = [];
            const all = (selector: string) =>
              Array.from(document.querySelectorAll<HTMLElement>(selector));
            const outside = (inner: DOMRect, outer: DOMRect) =>
              inner.left < outer.left - 1 ||
              inner.right > outer.right + 1 ||
              inner.top < outer.top - 1 ||
              inner.bottom > outer.bottom + 1;
            if (document.documentElement.scrollWidth > innerWidth + 1)
              problems.push("page overflow");
            const fields = all(
              ".composer aside > label > :is(input,select),.voyage input[type=date]",
            );
            const pictures = all(".moodboard .editorial");
            for (const el of [...fields, ...pictures]) {
              const box = el.getBoundingClientRect();
              if (outside(box, el.parentElement!.getBoundingClientRect()))
                problems.push(el.tagName + " exceeds parent");
              if (box.width < 1 || box.height < 1)
                problems.push("collapsed control or photo");
              if (el.matches("input[type=date]") && box.width < 180)
                problems.push("insufficient date space");
              if (
                el.matches(".editorial") &&
                outside(box, el.closest("section")!.getBoundingClientRect())
              )
                problems.push("photo exceeds card");
            }
            const boxes = [...fields, ...pictures].map((e) =>
              e.getBoundingClientRect(),
            );
            boxes.forEach((a, i) => {
              for (const b of boxes.slice(i + 1))
                if (
                  a.left < b.right - 1 &&
                  b.left < a.right - 1 &&
                  a.top < b.bottom - 1 &&
                  b.top < a.bottom - 1
                )
                  problems.push("overlap");
            });
            return [...new Set(problems)];
          });
          if (issues.length)
            errors.push(view + " " + width + " " + issues.join(", "));
          if (process.env.QA_SHOTS && width === 393)
            await page.screenshot({
              path: process.env.QA_SHOTS + "/" + lang + "-" + view + ".png",
            });
        }
        await page.setViewportSize({ width: 393, height: 852 });
      }
      await expect(page.locator(".composer input[type=date]")).toHaveCount(1);
      await check("styling");
      await nav
        .getByRole("button", {
          name: he ? "השראה" : "Inspiration",
          exact: true,
        })
        .tap();
      await expect(page.locator(".moodboard .editorial")).toHaveCount(3);
      await nav
        .getByRole("button", {
          name: he ? "שיחה עם הסטייליסטית" : "Stylist chat",
        })
        .hover();
      await expect(nav.locator('[aria-pressed="true"]')).toHaveCount(1);
      const selected = await nav.evaluate((el) => {
        const active = el.querySelector('[aria-pressed="true"]')!;
        return Array.from(el.querySelectorAll("button")).filter(
          (b) =>
            getComputedStyle(b).backgroundColor ===
            getComputedStyle(active).backgroundColor,
        ).length;
      });
      if (selected !== 1) errors.push("multiple highlighted tabs");
      await check("inspiration");
      await nav
        .getByRole("button", { name: he ? "תכנון נסיעה" : "Travel planner" })
        .tap();
      await expect(page.locator(".voyage input[type=date]")).toHaveCount(2);
      await check("travel");
      expect(errors).toEqual([]);
    },
  );
}

test("Hebrew crop stays local until analysis and protects manual changes", async ({
  page,
}) => {
  const { origin, errors } = await setup(page, "he");
  let requests = 0;
  const garment = {
    name: "פריט",
    category: "Bottom",
    subcategory: "מכנסיים",
    weather: 3,
    season: "סתיו",
    style_tag: "קלאסי",
    material: "כותנה",
    status: "available",
    color: "blue",
  };
  await page.route("**/api/v1/items?*", (route) =>
    route.fulfill({
      json: [
        { ...garment, id: "a1", formal_level: 3 },
        { ...garment, id: "b2", formal_level: 2 },
      ],
    }),
  );
  await page.route("**/api/v1/recognize", (route) => {
    requests++;
    return route.fulfill({
      json: {
        duplicate: null,
        regions: [
          {
            category: "Bottom",
            kind: "Trousers",
            score: 0.89,
            colors: ["blue", "white"],
            striped: true,
            photo: readFileSync("pwa/icon-180.png").toString("base64"),
          },
        ],
      },
    });
  });
  await page.setViewportSize({ width: 320, height: 720 });
  await page.goto(origin);
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await button("הוספת פריט").tap();
  await page.locator("input[multiple]").setInputFiles("pwa/icon-512.png");
  await page
    .locator(".portrait img")
    .evaluate((img: HTMLImageElement) => img.decode());
  const cropButton = button("חיתוך תמונה");
  await cropButton.evaluate((el) =>
    el.scrollIntoView({ block: "center", behavior: "instant" }),
  );
  await cropButton.tap();
  await expect(page.locator(".cropEditor")).toBeVisible();
  await page
    .locator(".cropStage img")
    .evaluate((img: HTMLImageElement) => img.decode());
  const frame = page.locator(".cropFrame");
  await expect(frame).toBeVisible();
  const point = (await frame.boundingBox())!;
  await page.mouse.move(point.x + 1, point.y + 1);
  await page.mouse.down();
  await page.mouse.move(
    point.x + point.width * 0.25,
    point.y + point.height * 0.25,
    { steps: 5 },
  );
  await page.mouse.up();
  await expect
    .poll(async () => (await frame.boundingBox())!.width)
    .toBeLessThan(point.width * 0.82);
  expect(
    await page.locator("dialog").evaluate((d) => d.scrollWidth - d.clientWidth),
  ).toBeLessThanOrEqual(1);
  await button("איפוס").tap();
  await expect(page.getByRole("slider", { name: "שמאל" })).toHaveValue("0");
  await page.getByRole("slider", { name: "שמאל" }).fill("10");
  await button("אישור חיתוך").tap();
  await expect
    .poll(() =>
      page
        .locator(".portrait img")
        .evaluate((i: HTMLImageElement) => i.naturalWidth),
    )
    .toBe(461);
  expect(requests).toBe(0);
  const name = page.getByLabel("שם הפריט");
  await name.fill("השם שלי");
  await page.getByLabel("מילוי אוטומטי מתמונה").check();
  await expect(page.getByLabel("תת־קטגוריה")).toHaveValue("מכנסיים");
  await expect(name).toHaveValue("השם שלי");
  await expect(page.getByLabel("צבע נוסף", { exact: true })).toHaveValue("לבן");
  await expect(page.getByLabel("דוגמה", { exact: true })).toHaveValue("פסים");
  await expect(page.getByLabel("עונה", { exact: true })).toHaveValue("סתיו");
  await expect(page.getByLabel("בד לפי התווית")).toHaveValue("");
  await expect(page.getByRole("combobox", { name: "רשמיות" })).toHaveValue("");
  await expect(page.getByRole("combobox", { name: /מזג אוויר/ })).toHaveValue(
    "3",
  );
  await button("הסרת תמונה").tap();
  await expect(page.getByLabel("תת־קטגוריה")).toHaveValue("");
  await expect(name).toHaveValue("השם שלי");
  await page.locator("input[multiple]").setInputFiles("pwa/icon-192.png");
  await expect(page.getByLabel("תת־קטגוריה")).toHaveValue("מכנסיים");
  expect(requests).toBe(2);
  expect(errors).toEqual([]);
});
