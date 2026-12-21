import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";

test.use({ serviceWorkers: "block", isMobile: true, hasTouch: true });
for (const lang of ["he", "en"]) {
  test("Signed-in closet layout · " + lang, async ({ page }) => {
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
    let filled = false;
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
        if (url.pathname === "/api/v1/items")
          return route.fulfill({
            json: filled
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
    const issues: string[] = [];
    for (const full of [false, true]) {
      filled = full;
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
}
