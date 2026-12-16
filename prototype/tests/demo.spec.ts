import { test, expect, type Page } from "@playwright/test";

// Supply the actual bundled document. Every other request fails the test.
async function load(page: Page, q = "") {
  const external: string[] = [];
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route("**/*", (route) => {
    const req = route.request();
    if (
      req.isNavigationRequest() &&
      req.url().startsWith("http://localhost:4310/")
    )
      return route.fulfill({
        path: "dist/index.html",
        contentType: "text/html",
      });
    external.push(req.url());
    return route.abort();
  });
  await page.goto("http://localhost:4310/" + q);
  await page.evaluate(() => document.fonts.ready);
  return () => {
    expect(external).toEqual([]);
    expect(errors).toEqual([]);
  };
}
function button(page: Page, name: string) {
  return page.getByRole("button", { name, exact: true });
}

test("Hebrew, switch design in place, toggle language and dark mode, keep the chosen outfit", async ({
  page,
}) => {
  const verify = await load(page);
  await expect(page.locator("html")).toHaveAttribute("data-theme", "Soft");
  await button(page, "לוק הבא").click();
  for (const theme of ["Bold", "Soft", "Studio"]) {
    await button(page, "בחירת עיצוב").click();
    await page.getByText("Forma " + theme).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
    await expect(page.locator(".storyText h2")).toHaveText("בוקר בפגישה");
  }
  await button(page, "פרופיל והגדרות").click();
  await page.getByRole("dialog").getByText("English").click();
  await button(page, "Dark mode").click();
  await page.keyboard.press("Escape");
  await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
  await expect(page.locator("html")).toHaveClass("night");
  await expect(page.locator(".storyText h2")).toHaveText("Office hours");
  verify();
});
test("save, lock, remix, swap, plan, record and remove", async ({ page }) => {
  const verify = await load(page, "?lang=en");
  await button(page, "Save · City casual").click();
  await button(page, "Edit look").click();
  await button(page, "Lock · Blue striped shirt").click();
  await button(page, "Remix").click();
  await expect(button(page, "Lock · Blue striped shirt")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await button(page, "Swap · Wide-leg jeans").click();
  await page.getByText("Satin midi skirt").click();
  await expect(button(page, "Lock · Satin midi skirt")).toBeVisible();
  await button(page, "Schedule").click();
  await page.getByLabel("Occasion (optional)").fill("Brunch");
  await button(page, "Save to planner").click();
  await button(page, "Planner").click();
  await expect(page.getByText("Brunch")).toBeVisible();
  await button(page, "Remove plan").click();
  await expect(page.getByText("Brunch")).toHaveCount(0);
  await button(page, "Styling").click();
  await button(page, "Saved").click();
  await page.locator(".savedArt").click();
  await button(page, "Wear today").click();
  await button(page, "Planner").click();
  await button(page, "Today").last().click();
  await expect(page.locator(".dayPanel")).toContainText("Worn");
  verify();
});
test("phone demo item stays local, is searchable and disappears on reload", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  const verify = await load(page);
  await button(page, "הוספה").click();
  await page
    .locator("input[type=file]")
    .first()
    .setInputFiles("src/assets/editorial.webp");
  await expect(page.locator("img.preview")).toBeVisible();
  await page.getByLabel("שם הפריט").fill("פריט לבדיקה");
  await button(page, "הוספה לארון").click();
  await page.getByRole("searchbox").fill("לבדיקה");
  await expect(page.locator(".grid .card")).toHaveCount(1);
  await page.locator(".card .love").click();
  await button(page, "מועדפים בלבד").click();
  await page.locator(".tile").click();
  await button(page, "יצירת לוק עם הפריט").click();
  await expect(button(page, "נעילה · פריט לבדיקה")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.reload();
  await button(page, "ארון").click();
  await expect(page.locator(".card")).toHaveCount(12);
  verify();
});
test("mobile gallery, sample city and interactive packing checklist", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const verify = await load(page, "?lang=en");
  await page.locator(".weather").click();
  await page.getByText("Jerusalem").click();
  await expect(page.locator(".weather")).toContainText("20°");
  await page.locator(".inspirations .love").first().click();
  await page.locator(".photoCard").first().click();
  await button(page, "Open in builder").click();
  await button(page, "Saved").click();
  await expect(page.locator(".photoCard")).toHaveCount(1);
  await button(page, "Trips").click();
  await page.getByRole("checkbox").first().check();
  await button(page, "Today").click();
  await button(page, "Trips").click();
  await expect(page.getByRole("checkbox").first()).toBeChecked();
  verify();
});
for (const language of ["he", "en"])
  for (const theme of ["Soft", "Studio", "Bold"]) {
    test(`${language} ${theme}: no page overflow across viewport widths`, async ({
      page,
    }) => {
      const verify = await load(page, `?lang=${language}&theme=${theme}`);
      for (const width of [
        320, 375, 390, 430, 740, 768, 900, 920, 1051, 1240, 1440,
      ]) {
        await page.setViewportSize({ width, height: 850 });
        for (const nav of [0, 1, 2, 3, 4]) {
          const visible = page.locator("nav:visible button:not(.mobileAdd)");
          await visible.nth(nav).click();
          const overflow = await page.evaluate(
            () => document.documentElement.scrollWidth - innerWidth,
          );
          expect(overflow, `page ${nav}, width ${width}`).toBeLessThanOrEqual(
            0,
          );
        }
      }
      verify();
    });
  }
test("calendar edits preserve the original locked look and a manual item uses its correct slot", async ({
  page,
}) => {
  const verify = await load(page, "?lang=en");
  await button(page, "Add item").click();
  await page.getByLabel("Item name").fill("Linen top");
  await button(page, "Add to closet").click();
  await page.locator(".card .tile").first().click();
  await button(page, "Build around this item").click();
  await expect(page.locator(".canvas .g0 .manual")).toBeVisible();
  await button(page, "Remix").click();
  await expect(page.locator(".canvas .g0 .manual")).toBeVisible();
  await button(page, "Planner").click();
  await page.locator(".week button").nth(1).click();
  await button(page, "Edit plan").click();
  await page.keyboard.press("Escape");
  await button(page, "Styling").click();
  await expect(button(page, "Lock · Linen top")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  verify();
});
