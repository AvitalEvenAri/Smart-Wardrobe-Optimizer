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
  await page.route("**/*", (route) => {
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
