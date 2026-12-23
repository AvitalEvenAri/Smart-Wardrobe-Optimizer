import { chromium } from "@playwright/test";
import { expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
const [url, dir, source] = process.argv.slice(2);
const browser = await chromium.launch({
  executablePath: existsSync("/usr/bin/chromium")
    ? "/usr/bin/chromium"
    : undefined,
});
try {
  const mobile = await browser.newContext({
    viewport: { width: 390, height: 844 },
  });
  const p = await mobile.newPage();
  p.setDefaultTimeout(10000);
  const pageErrors = [];
  p.on("pageerror", (e) => pageErrors.push(e.name));
  const click = (name) => p.getByRole("button", { name, exact: true }).click();
  const user = randomUUID(),
    password = randomUUID();
  async function credentials(login, create = true) {
    if (create) await click("Register");
    await p.locator("[name=username]").fill(login);
    await p.locator("[name=password]").fill(password);
    await click(create ? "Create account" : "Sign in");
    await expect(p.getByRole("heading", { name: "My closet" })).toBeVisible();
  }
  const transferred = (page) =>
    page.evaluate(() =>
      performance
        .getEntriesByType("resource")
        .filter((entry) => new URL(entry.name).pathname.startsWith("/assets/"))
        .reduce((total, entry) => total + entry.transferSize, 0),
    );
  await p.goto(url);
  await p.getByRole("heading").first().waitFor();
  await p.evaluate(() => document.fonts.ready);
  const cold = await transferred(p);
  const revisit = await mobile.newPage();
  await revisit.goto(url);
  await revisit.getByRole("heading").first().waitFor();
  await revisit.evaluate(() => document.fonts.ready);
  const warm = await transferred(revisit);
  console.log("Public assets in bytes", { cold, warm });
  expect(warm).toBeLessThan(cold);
  await revisit.close();
  await click("התקנת האפליקציה");
  await click("iPhone / iPad");
  await expect(p.getByRole("dialog")).toContainText("Safari");
  if (process.env.FORMA_SHOTS)
    await p.screenshot({ path: process.env.FORMA_SHOTS + "/Install.png" });
  await p.keyboard.press("Escape");
  await click("English");
  await p.setViewportSize({ width: 320, height: 720 });
  await click("Install app");
  await click("Android");
  await expect(p.getByRole("dialog")).toContainText("Chrome");
  expect(await p.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  );
  await click("Close");
  await p.setViewportSize({ width: 390, height: 844 });
  await p.waitForFunction(() => !!navigator.serviceWorker.controller);
  await p.context().setOffline(true);
  await expect(p.getByText(/You’re offline/)).toBeVisible();
  await p.reload({ waitUntil: "domcontentloaded" });
  await expect(p.getByText("אין חיבור לארון")).toBeVisible();
  await p.context().setOffline(false);
  await p.getByRole("link", { name: /Retry/ }).click();
  await p.waitForLoadState("load");
  await credentials(user);
  await click("Add item");
  await p
    .locator("input[multiple]")
    .setInputFiles([dir + "/shirt.jpg", dir + "/shirt.jpg"]);
  await p.getByLabel("Item name").fill("First");
  await click("Save & next");
  await expect(p.getByLabel("Item name")).toHaveValue("");
  await p.getByLabel("Item name").fill("Second");
  await click("Save");
  await expect(p.locator(".card")).toHaveCount(2);
  await p.reload();
  await expect(p.locator(".card img")).toHaveCount(2);
  const photo = await p.locator(".card img").first().getAttribute("src");
  const privateResponse = await p.request.get(url + photo);
  expect(privateResponse.status()).toBe(200);
  expect(privateResponse.headers()["cache-control"]).toBe("no-store");
  // A separate desktop session shares the mobile closet, but not its cookie.
  const desk = await browser.newPage({
    viewport: { width: 1366, height: 900 },
  });
  desk.on("pageerror", (e) => pageErrors.push(e.name));
  await desk.goto(url);
  expect((await desk.request.get(url + photo)).status()).toBe(401);
  await desk.getByRole("button", { name: "English" }).click();
  await desk.locator("[name=username]").fill(user);
  await desk.locator("[name=password]").fill(password);
  await desk.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(desk.locator(".card img")).toHaveCount(2);
  expect((await desk.request.get(url + photo)).status()).toBe(200);
  const archive = desk.waitForEvent("download");
  await desk.getByRole("link", { name: "Download archive" }).click();
  await (await archive).saveAs(dir + "/export.zip");
  await p.getByText("First", { exact: true }).click();
  await p.getByLabel("Item name").fill("Blouse");
  await p.locator("dialog select").nth(1).selectOption("laundry");
  await click("Save");
  await expect(p.locator(".card").filter({ hasText: "Blouse" })).toHaveCount(1);
  await desk.reload();
  await expect(
    desk.locator(".card").filter({ hasText: "Blouse" }),
  ).toContainText("Laundry");
  await desk.getByRole("button", { name: "Sign out" }).click();
  await expect(desk.locator("[name=password]")).toBeVisible();
  expect((await desk.request.get(url + photo)).status()).toBe(401);
  await desk.close();
  await click("Favorite Blouse");
  await click("Favorites");
  await expect(p.locator(".card")).toHaveCount(1);
  await expect(p.locator(".card")).toContainText("Laundry");
  await click("Favorites");
  await p.getByText("Second", { exact: true }).click();
  await click("Delete item");
  await click("Confirm deletion");
  await expect(p.locator(".card")).toHaveCount(1);
  const privateImage = await p.locator(".card img").first().getAttribute("src");
  expect(await p.evaluate(() => caches.keys())).toEqual([]);
  const other = await p.context().newPage();
  await other.goto(url);
  await expect(other.locator(".card")).toHaveCount(1);
  await click("Sign out");
  await expect(
    other.getByRole("heading", { name: "Your own closet" }),
  ).toBeVisible();
  await other.close();
  await credentials(randomUUID());
  await expect(p.locator(".card")).toHaveCount(0);
  expect((await p.request.get(url + privateImage)).status()).toBe(404);
  await click("Style studio");
  await expect(p.locator(".composer")).toContainText("Add an available dress");
  await click("Back to closet");
  await click("Add item");
  await p.locator("input[multiple]").setInputFiles(dir + "/pair.webp");
  await click("Identify & cut out");
  await expect(p.locator(".region")).toHaveCount(2);
  await click("Review all cutouts");
  await expect(p.getByRole("button", { name: "Save & next" })).toBeVisible();
  await click("Remove photo");
  await expect(
    p.getByRole("button", { name: "Save", exact: true }),
  ).toBeVisible();
  await p.keyboard.press("Escape");
  await click("Add item");
  // Crop just the trousers on the device before inviting the server to analyze.
  let scans = 0;
  p.on("request", (r) => {
    if (r.url().endsWith("/api/v1/recognize")) scans++;
  });
  await p.locator("input[multiple]").setInputFiles(dir + "/pair.webp");
  await click("Crop photo");
  await expect(p.getByRole("slider", { name: "Left" })).toBeEnabled();
  await p.getByRole("slider", { name: "Left" }).press("End");
  await click("Cancel crop");
  await click("Crop photo");
  const left = p.getByRole("slider", { name: "Left" });
  await expect(left).toBeEnabled();
  await expect(left).toHaveValue("0");
  await left.fill("50");
  await expect(left).toHaveValue("50");
  if (process.env.FORMA_SHOTS)
    await p.screenshot({ path: process.env.FORMA_SHOTS + "/Crop.png" });
  await click("Apply crop");
  await expect(p.locator(".cropEditor")).toHaveCount(0);
  await expect
    .poll(() => p.locator(".portrait img").evaluate((i) => i.naturalWidth))
    .toBe(512);
  expect(scans).toBe(0);
  await p.getByLabel("Auto-fill from photo").check();
  await expect(p.getByLabel("Item name")).toHaveValue("Trousers");
  await expect(
    p.getByRole("combobox", { name: "Category", exact: true }),
  ).toHaveValue("Bottom");
  expect(scans).toBe(1);
  await p.getByLabel("Auto-fill from photo").uncheck();
  await expect(p.locator(".region")).toContainText("Trousers");
  const shots = process.env.FORMA_SHOTS;
  if (shots) await p.screenshot({ path: shots + "/Recognition.png" });
  await click("Use cutout");
  await expect(p.getByLabel("Item name")).toHaveValue("Trousers");
  await p.getByLabel("Item name").fill("מכנסי פשתן");
  await click("Save");
  await expect(p.locator(".card")).toHaveCount(1);
  const headers = { "X-Forma": "1" };
  for (const [name, category, color, file] of [
    ["חולצת פולו", "Top", "כחול כהה", "top"],
    ["חצאית סאטן", "Bottom", "שמנת", "skirt"],
    ["נעלי עור", "Footwear", "חום", "shoes"],
  ]) {
    const response = await p.request.post(url + "/api/v1/items/with-photo", {
      headers,
      multipart: {
        fields: JSON.stringify({
          name,
          category,
          color,
          weather: 3,
          formal_level: 2,
        }),
        photo: {
          name: file + ".webp",
          mimeType: "image/webp",
          buffer: readFileSync(dir + "/" + file + ".webp"),
        },
      },
    });
    expect(response.status()).toBe(201);
  }
  await p.reload();
  await p.getByText("חולצת פולו", { exact: true }).click();
  await click("Style this item");
  await expect(p.locator(".ensemble article")).toHaveCount(3);
  await expect(
    p.getByRole("button", { name: "Lock חולצת פולו" }),
  ).toHaveAttribute("aria-pressed", "true");
  const swap = p.locator(".ensemble select").nth(1);
  const before = await swap.inputValue();
  await click("Remix");
  await expect(swap).not.toHaveValue(before);
  await swap.selectOption(before);
  await expect(swap).toHaveValue(before);
  await click("Save look");
  await click("Dislike");
  await p.getByLabel("Why?").selectOption("comfort");
  await click("Wore it");
  await expect(p.locator(".journal")).toContainText("Wear journal · 1");
  await p.reload();
  await click("Style studio");
  await expect(p.locator(".journal")).toContainText("Wear journal · 1");
  await p
    .locator(".journal section")
    .first()
    .getByRole("button")
    .first()
    .click();
  await expect(p.getByLabel("Why?")).toHaveValue("comfort");
  await click("Like");
  await click("עברית");
  await expect(p.locator(".ensemble img")).toHaveCount(3);
  await expect(p.locator(".studio")).toBeEnabled();
  expect(await p.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
  );
  if (shots)
    await p.screenshot({ path: shots + "/Mobile.png", fullPage: true });
  await p.setViewportSize({ width: 1300, height: 900 });
  if (shots)
    await p.screenshot({ path: shots + "/Studio.png", fullPage: true });
  await click("מצב תצוגה");
  await p.setViewportSize({ width: 360, height: 800 });
  expect(await p.evaluate(() => document.documentElement.scrollWidth)).toBe(
    360,
  );
  await click("מצב תצוגה");
  await click("English");
  await click("Undo wear");
  await expect(p.locator(".journal")).toContainText("Wear journal · 0");
  await click("Style DNA");
  await click("Minimal");
  await click("navy");
  await click("cream");
  await click("pink");
  await click("עברית");
  await p.setViewportSize({ width: 1280, height: 900 });
  await p.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  if (shots) await p.screenshot({ path: shots + "/DNA.png", fullPage: true });
  await click("English");
  await click("Save preferences");
  await expect(
    p.getByRole("combobox", { name: "Style", exact: true }),
  ).toHaveValue("minimal");
  await p.reload();
  await click("Style studio");
  await expect(
    p.getByRole("combobox", { name: "Style", exact: true }),
  ).toHaveValue("minimal");
  await p.locator(".fabric").first().scrollIntoViewIfNeeded();
  const area = await p.locator(".fabric").first().boundingBox();
  await p.mouse.move(area.x + 36, area.y + 80);
  await p.mouse.down();
  await p.mouse.move(area.x + 160, area.y + 80, { steps: 7 });
  await p.mouse.up();
  await expect(p.getByText("Rated · Like")).toBeVisible();
  await p.getByLabel("Event", { exact: true }).fill("ארוחת ערב");
  await click("Plan outfit");
  await expect(p.locator(".planner")).toContainText("ארוחת ערב");
  await click("Next month");
  await expect(p.locator(".planner article")).toHaveCount(0);
  await click("Style this date");
  await p.getByLabel("Event", { exact: true }).fill("Weekend");
  await click("Plan outfit");
  await expect(p.locator(".planner")).toContainText("Weekend");
  await click("Cancel plan");
  await expect(p.locator(".planner article")).toHaveCount(0);
  await click("Today");
  await expect(p.locator(".planner")).toContainText("ארוחת ערב");
  await click("עברית");
  await p.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  if (shots)
    await p.screenshot({ path: shots + "/Calendar.png", fullPage: true });
  await p.setViewportSize({ width: 390, height: 844 });
  await click("לבשתי");
  await expect(p.locator(".planner article")).toContainText("נלבש");
  await click("תובנות");
  await expect(p.locator(".revive button")).toHaveCount(1);
  await p.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  if (shots)
    await p.screenshot({ path: shots + "/Insights.png", fullPage: true });
  expect(await p.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
  );
  await p.locator(".revive button").first().click();
  await expect(p.locator('.fabric button[aria-pressed="true"]')).toHaveCount(1);
  await click("English");
  await click("Travel planner");
  await p.getByLabel("First city").fill("Paris");
  await p.getByLabel("Day city 3").fill("Lyon");
  await p.getByRole("combobox", { name: "Laundry" }).selectOption("1");
  const route = "**/api/v1/style/forecast";
  await p.route(route, (r) =>
    r.fulfill({
      json: { place: "Paris, FR", temperature: 19, rain: 25, score: 3 },
    }),
  );
  await p.getByRole("button", { name: "Check forecast" }).first().click();
  await expect(p.locator(".voyage")).toContainText("Paris, FR");
  await p.unroute(route);
  await p.route(route, (r) =>
    r.fulfill({ contentType: "application/json", body: "null" }),
  );
  await p.getByRole("button", { name: "Check forecast" }).last().click();
  await expect(p.locator(".voyage")).toContainText("Unavailable");
  await p.unroute(route);
  await p.getByLabel("Temperature 1").selectOption("2");
  await expect(p.locator(".voyage")).not.toContainText("Paris, FR");
  await p.getByLabel("Temperature 1").selectOption("3");
  await click("Build and save");
  await expect(p.locator(".packLine")).toHaveCount(3);
  await p.locator(".packLine input").first().click();
  await expect(p.locator(".voyage progress")).toHaveAttribute("value", "1");
  await p.reload();
  await click("Travel planner");
  await expect(p.locator(".packLine input").first()).toBeChecked();
  await p.getByRole("button", { name: "Add to calendar" }).last().click();
  await expect(p.locator(".voyage")).toContainText("On calendar");
  await click("עברית");
  await p.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  expect(await p.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
  );
  if (shots)
    await p.screenshot({ path: shots + "/Packing.png", fullPage: true });
  await p.setViewportSize({ width: 1280, height: 900 });
  if (shots)
    await p.screenshot({ path: shots + "/Travel.png", fullPage: true });
  await click("עריכת נסיעה");
  if (shots)
    await p.screenshot({ path: shots + "/Itinerary.png", fullPage: true });
  await click("English");
  await click("Cancel");
  p.once("dialog", (dialog) => dialog.accept());
  await click("Delete trip");
  await expect(p.getByLabel("First city")).toHaveValue("");
  await click("Inspiration");
  await p.locator(".choosePhoto input").setInputFiles(dir + "/pair.webp");
  await click("Detect pieces");
  await expect(p.locator(".target")).toHaveCount(2);
  const slots = p.locator(".target select");
  await slots.nth(0).selectOption("Top");
  await slots.nth(1).selectOption("Bottom");
  await p
    .locator(".target")
    .first()
    .getByRole("button", { name: "Pick color" })
    .click();
  await p.locator(".reference img").click({ position: { x: 100, y: 95 } });
  await p
    .locator(".target")
    .first()
    .getByLabel("Color", { exact: true })
    .fill("navy");
  await click("Add manually");
  await slots.last().selectOption("Bag");
  await click("Confirm and match");
  await expect(p.locator(".comparison")).toHaveCount(3);
  await expect(p.locator(".comparison").last()).toContainText(
    "No piece in this category",
  );
  await expect(p.locator(".comparison a").last()).toHaveAttribute(
    "href",
    /google.com.*Bags/,
  );
  await p.getByLabel("Inspiration name").fill("Paris weekend");
  await p.getByLabel("Learn from these colors and style").check();
  await click("Save to collection");
  await expect(p.locator(".bookmark")).toHaveCount(1);
  await click("עברית");
  await p.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  if (shots)
    await p.screenshot({ path: shots + "/Inspiration.png", fullPage: true });
  await p.setViewportSize({ width: 390, height: 844 });
  expect(await p.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
  );
  if (shots) await p.screenshot({ path: shots + "/Match.png", fullPage: true });
  await click("English");
  await click("Complete in studio");
  await expect(p.locator('.fabric button[aria-pressed="true"]')).toHaveCount(2);
  await p.reload();
  await click("Inspiration");
  await p.locator(".bookmark button").first().click();
  await expect(p.locator(".target")).toHaveCount(3);
  await expect(p.locator(".reference img")).toHaveCount(0);
  p.once("dialog", (dialog) => dialog.accept());
  await click("Delete inspiration Paris weekend");
  await expect(p.locator(".bookmark")).toHaveCount(0);
  await click("Stylist chat");
  await p
    .getByLabel("Styling request")
    .fill("יש לי מחר דייט בערב עם חצאית סאטן");
  await click("Send");
  await expect(p.locator(".suggestion")).toContainText("חצאית סאטן");
  await click("Another look");
  await expect(p.locator(".suggestion")).toHaveCount(2);
  await click("New chat");
  await p.getByLabel("Styling request").fill("מחר לעבודה עם חולצת פולו");
  await click("Send");
  await expect(p.locator(".suggestion")).toContainText("חולצת פולו");
  await click("עברית");
  await p.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  expect(await p.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
  );
  if (shots) await p.screenshot({ path: shots + "/Chat.png", fullPage: true });
  await p.setViewportSize({ width: 1280, height: 900 });
  if (shots)
    await p.screenshot({ path: shots + "/ChatDesktop.png", fullPage: true });
  await click("English");
  await click("Open in studio");
  await expect(p.locator('.fabric button[aria-pressed="true"]')).toHaveCount(1);
  await expect(p.getByRole("combobox", { name: "Occasion" })).toHaveValue(
    "work",
  );
  await click("Before you buy");
  await p.locator(".photoPick input").setInputFiles(dir + "/top.webp");
  await click("Identify & cut out");
  await click("Details only");
  await p.getByLabel("Item name").fill("חולצה חדשה");
  await p.getByLabel("Category").selectOption("Top");
  await p.getByLabel("Color", { exact: true }).fill("כחול כהה");
  await p
    .getByRole("combobox", { name: "Weather", exact: true })
    .selectOption("3");
  await p.getByLabel("Formality").selectOption("2");
  await p.getByLabel("Price").fill("199");
  await p.getByLabel("Budget").fill("150");
  await click("Check compatibility");
  await expect(p.locator(".receipt")).toContainText("Over your budget");
  await expect(p.locator(".receipt")).toContainText("50–100%");
  await expect(p.locator(".owned").first()).toContainText("חולצת פולו");
  await p.getByLabel("Budget").fill("220");
  await expect(p.locator(".receipt")).toContainText("Check your closet first");
  await click("עברית");
  await p.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  if (shots) await p.screenshot({ path: shots + "/Shop.png", fullPage: true });
  await p.setViewportSize({ width: 390, height: 844 });
  expect(await p.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
  );
  await click("English");
  await click("Style instead");
  await expect(p.locator('.fabric button[aria-pressed="true"]')).toHaveCount(1);
  await click("Back to closet");
  const privateItems = await (
    await p.request.get(url + "/api/v1/items")
  ).json();
  const top = privateItems.find((i) => i.category === "Top");
  const changed = await p.request.put(url + "/api/v1/items/" + top.id, {
    headers,
    data: {
      name: top.name,
      category: "Top",
      color: top.color,
      status: "laundry",
      weather: 3,
      formal_level: 2,
    },
  });
  expect(changed.status()).toBe(200);
  await p.reload();
  await click("Insights");
  await click("Cost per wear");
  await p.getByLabel("Find by name").fill(top.name);
  await click("Set price");
  await p.getByLabel("Purchase price").fill("125.50");
  await p.getByRole("combobox", { name: "Currency" }).selectOption("EUR");
  await click("Save price");
  await expect(p.locator(".costPanel article b")).toContainText(
    "€125.50 per wear",
  );
  await p.reload();
  await click("Insights");
  await click("Cost per wear");
  await expect(p.locator(".costPanel")).toContainText("€125.50 per wear");
  await click("Capsule & gaps");
  await expect(p.locator(".rotation")).toContainText(
    "Matching pieces are in laundry",
  );
  await click("View laundry");
  await expect(p.locator(".rotation .turnRow")).toContainText(
    "Additional looks · 2",
  );
  await click("עברית");
  await p.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  if (shots)
    await p.screenshot({ path: shots + "/Laundry.png", fullPage: true });
  await click("English");
  await click("Mark clean");
  await expect(p.locator(".rotation")).toContainText("Basket empty");
  await click("Capsule & gaps");
  await expect(p.locator(".capGrid>div")).toHaveCount(3);
  await p.getByRole("combobox", { name: "Item cap" }).selectOption("2");
  await expect(p.locator(".capGrid>div")).toHaveCount(2);
  await p.getByRole("combobox", { name: "Item cap" }).selectOption("6");
  await expect(p.locator(".capGrid>div")).toHaveCount(3);
  await click("עברית");
  await p.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  expect(await p.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
  );
  if (shots)
    await p.screenshot({ path: shots + "/CapsulePhone.png", fullPage: true });
  await p.setViewportSize({ width: 1280, height: 900 });
  if (shots)
    await p.screenshot({ path: shots + "/Capsule.png", fullPage: true });
  await click("סגנון ואתגרים");
  await expect(p.locator(".rotation .capHero").first()).toContainText("1 / 3");
  if (shots)
    await p.screenshot({ path: shots + "/Challenges.png", fullPage: true });
  await click("עלות ללבישה");
  await expect(p.locator(".costPanel")).toContainText("125.50");
  if (shots) await p.screenshot({ path: shots + "/Costs.png", fullPage: true });
  await click("קפסולה וחוסרים");
  await p.locator("button.turnRow").first().click();
  await expect(p.locator('.fabric button[aria-pressed="true"]')).toHaveCount(2);
  await click("English");
  await click("Back to closet");
  for (const row of await (await p.request.get(url + "/api/v1/items")).json())
    expect(
      (
        await p.request.delete(url + "/api/v1/items/" + row.id, { headers })
      ).status(),
    ).toBe(204);
  await p.setViewportSize({ width: 390, height: 844 });
  await click("Sign out");
  await credentials(user, false);
  await expect(p.locator(".card")).toContainText("Blouse");
  await expect(p.locator(".card .love")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await click("Import");
  await p.locator("dialog input").setInputFiles(source);
  await click("Preview import");
  await expect(p.locator("dialog")).toContainText("New 12");
  await click("Confirm import");
  await expect(p.locator(".card")).toHaveCount(13);
  await click("Import");
  await p.locator("dialog input").setInputFiles(source);
  await click("Preview import");
  await expect(p.locator("dialog")).toContainText("Existing 12");
  await p.keyboard.press("Escape");
  await click("עברית");
  expect(await p.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
  );
  await p.setViewportSize({ width: 1300, height: 900 });
  await expect(p.locator(".card")).toHaveCount(13);
  expect(pageErrors).toEqual([]);
} finally {
  await browser.close();
}
