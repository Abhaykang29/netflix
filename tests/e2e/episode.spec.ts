import { expect, test, type Page } from "@playwright/test";
import path from "node:path";

const output = (name: string) => path.resolve("..", "outputs", `black-bell-${name}.png`);

async function finishLocations(page: Page, screenshotFirst = false) {
  for (const location of ["Old Library", "Moonlit Greenhouse", "Forbidden Society Room"]) {
    await page.getByRole("button", { name: new RegExp(location) }).click();
    const hotspots = page.locator(".hotspot");
    for (let index = 0; index < 2; index++) {
      await hotspots.nth(index).click();
      await page.getByRole("button", { name: "Pin to evidence board" }).click();
    }
    if (screenshotFirst && location === "Old Library") await page.screenshot({ path: output("gameplay.png"), fullPage: true });
    await page.getByRole("button", { name: "Mark location complete" }).click();
  }
}

async function solvePuzzle(page: Page) {
  for (const symbol of ["Moon", "Bell", "Thorn", "Eye"]) await page.locator(".symbol-grid button", { hasText: symbol }).click();
  await page.getByRole("button", { name: "Turn the lock" }).click();
}

async function interrogate(page: Page) {
  const questions = page.locator(".question-list button");
  await questions.nth(0).click(); await questions.nth(1).click(); await questions.nth(2).click();
  await page.getByRole("button", { name: "Rebuild the night" }).click();
}

test("solo player completes Case 01", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "BLACK BELL", exact: true })).toBeVisible();
  await page.screenshot({ path: output("opening.png"), fullPage: true });
  await page.getByRole("button", { name: "Solo investigation" }).click();
  await page.getByRole("button", { name: "Open the case file" }).click();
  await page.getByRole("button", { name: "Wait for midnight" }).click();
  await page.getByRole("button", { name: "Begin the investigation" }).click();
  await finishLocations(page, true);
  await page.screenshot({ path: output("puzzle.png"), fullPage: true });
  await solvePuzzle(page);
  await page.screenshot({ path: output("interrogation.png"), fullPage: true });
  await interrogate(page);
  await page.getByRole("button", { name: "Open the private vote" }).click();
  await page.locator(".suspect-choice-grid button").first().click();
  await page.getByRole("button", { name: "Lock first instinct" }).click();
  await page.getByRole("button", { name: "I have my answer" }).click();
  await page.locator(".suspect-choice-grid button").first().click();
  await expect(page.getByText("Mara Vale pulled both ropes.")).toBeVisible();
  await page.screenshot({ path: output("ending.png"), fullPage: true });
  await page.getByRole("button", { name: "Close the case file" }).click();
  await expect(page.getByText("DETECTIVE")).toBeVisible();
});

test("two phones join, receive private roles, vote, and finish the case", async ({ browser, page: host }) => {
  await host.goto("/host");
  await host.waitForTimeout(600);
  await host.getByRole("button", { name: "Create room" }).click();
  if (await host.getByRole("button", { name: "Create room" }).isVisible().catch(() => false)) await host.getByRole("button", { name: "Create room" }).click();
  const code = (await host.locator(".host-code strong").innerText()).trim();
  const phoneContextA = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const phoneContextB = await browser.newContext({ viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true });
  const ada = await phoneContextA.newPage(); const basil = await phoneContextB.newPage();
  for (const [phone, name] of [[ada, "Ada"], [basil, "Basil"]] as const) {
    await phone.goto(`/join?code=${code}`);
    await phone.waitForTimeout(600);
    await phone.getByLabel("Your name").fill(name);
    await phone.getByRole("button", { name: "Join room" }).click();
    await expect(phone.getByText("Seat confirmed.")).toBeVisible();
  }
  await expect(host.getByRole("button", { name: "Begin Case 01" })).toBeEnabled();
  await host.getByRole("button", { name: "Begin Case 01" }).click();
  await expect(ada.getByRole("heading", { name: "Investigator" })).toBeVisible();
  await expect(basil.getByRole("heading", { name: "Tracker" })).toBeVisible();
  await ada.screenshot({ path: output("phone-controller.png"), fullPage: true });
  await ada.getByRole("button", { name: "I understand" }).click();
  await basil.getByRole("button", { name: "I understand" }).click();
  await expect(host.getByRole("button", { name: "Everyone is ready" })).toBeEnabled();
  await host.getByRole("button", { name: "Everyone is ready" }).click();
  await host.getByRole("button", { name: "Wait for midnight" }).click();
  await host.getByRole("button", { name: "Begin the investigation" }).click();
  await finishLocations(host);
  await solvePuzzle(host);
  await interrogate(host);
  await host.getByRole("button", { name: "Open the private vote" }).click();
  await expect(ada.getByRole("heading", { name: "Who sealed the passage?" })).toBeVisible();
  await ada.locator(".phone-votes button").first().click();
  await basil.locator(".phone-votes button").first().click();
  await expect(host.getByRole("button", { name: "Reveal the split" })).toBeEnabled();
  await host.getByRole("button", { name: "Reveal the split" }).click();
  await host.getByRole("button", { name: "Make the final accusation" }).click();
  await host.locator(".suspect-choice-grid button").first().click();
  await expect(host.getByText("Mara Vale pulled both ropes.")).toBeVisible();
  await host.getByRole("button", { name: "Close the case file" }).click();
  await expect(host.getByText("DETECTIVE")).toBeVisible();
  await phoneContextA.close(); await phoneContextB.close();
});
