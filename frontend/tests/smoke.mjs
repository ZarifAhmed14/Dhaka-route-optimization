import { mkdir } from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright";

const browser = await chromium.launch({
  headless: true,
  ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}),
});
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
page.on("pageerror", (error) => errors.push(error.message));
page.on("response", (response) => response.status() >= 400 && !response.url().endsWith("/favicon.ico") && errors.push(`${response.status()} ${response.url()}`));

try {
  await mkdir("test-results", { recursive: true });
  await page.goto("http://127.0.0.1:5173", { waitUntil: "networkidle" });
  await page.getByRole("heading", { name: "Routewise Dhaka" }).waitFor();
  await assertCurrentStep(page, "Import");
  if (await page.getByRole("button", { name: "Import" }).count()) throw new Error("Workflow steps must not be buttons");
  await page.locator('input[type="file"]').setInputFiles({
    name: "unclear-columns.csv",
    mimeType: "text/csv",
    buffer: Buffer.from("ref,drop spot\nA-1,Dhanmondi Dhaka\n"),
  });
  await page.getByRole("heading", { name: "Review column mapping" }).waitFor();
  await assertCurrentStep(page, "Columns");
  await page.getByRole("button", { name: "Back" }).click();
  await assertCurrentStep(page, "Import");
  await page.locator('input[type="file"]').setInputFiles(path.resolve("../backend/data/sample_dispatch_orders.csv"));
  await page.getByRole("heading", { name: /need attention/ }).waitFor({ timeout: 20_000 });
  await assertCurrentStep(page, "Addresses");
  if (await page.getByRole("heading", { name: "Review column mapping" }).count()) throw new Error("Confident mappings should skip column review");
  await page.getByRole("button", { name: "Review column mapping" }).click();
  await page.getByRole("heading", { name: "Review column mapping" }).waitFor();
  await assertCurrentStep(page, "Columns");
  await page.getByRole("button", { name: "Process addresses" }).click();
  await page.getByRole("heading", { name: /need attention/ }).waitFor({ timeout: 20_000 });
  await assertCurrentStep(page, "Addresses");
  await page.getByRole("button", { name: "Accept estimates" }).click();
  await page.getByRole("heading", { name: "Build the dispatch run" }).waitFor();
  await assertCurrentStep(page, "Fleet");
  await page.getByLabel("Vehicles").fill("2");
  await page.getByLabel("Stops per vehicle").fill("4");
  await page.getByLabel("Driver 1 name").fill("Rafiq");
  await page.getByLabel("Driver 2 name").fill("Salma");
  await page.getByRole("button", { name: "Optimize routes" }).click();
  await page.getByRole("heading", { name: "2 driver routes" }).waitFor({ timeout: 30_000 });
  await assertCurrentStep(page, "Dispatch");
  if (await page.locator('[data-step-state="complete"]').count() !== 4) throw new Error("Four completed workflow steps expected");
  await page.screenshot({ path: "test-results/dispatch.png", fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByTestId("mobile-step-summary").getByText("Step 5 of 5", { exact: false }).waitFor();
  await page.screenshot({ path: "test-results/stepper-mobile.png", fullPage: false });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByRole("button", { name: "Publish to drivers" }).click();
  const share = page.getByRole("link", { name: "Share on WhatsApp" }).first();
  await share.waitFor();
  const message = decodeURIComponent(new URL(await share.getAttribute("href")).searchParams.get("text"));
  const routeUrl = message.match(/https?:\/\/\S+\/r\/\S+/)?.[0];
  if (!routeUrl) throw new Error("Driver route URL was not published");

  const driver = await browser.newPage({ viewport: { width: 390, height: 844 } });
  driver.on("pageerror", (error) => errors.push(error.message));
  driver.on("response", (response) => response.status() >= 400 && !response.url().endsWith("/favicon.ico") && errors.push(`${response.status()} ${response.url()}`));
  await driver.goto(routeUrl, { waitUntil: "networkidle" });
  await driver.getByRole("button", { name: "Mark delivered" }).first().click();
  await driver.getByText(/^1\/\d+$/).waitFor();
  await driver.screenshot({ path: "test-results/driver-route.png", fullPage: true });
  await driver.close();

  if (errors.length) throw new Error(`Browser console errors: ${errors.join(" | ")}`);
  console.log("Playwright smoke passed: import -> optimize -> publish -> delivered");
} finally {
  await browser.close();
}

async function assertCurrentStep(page, label) {
  const current = page.locator('[aria-current="step"]');
  if (await current.count() !== 1) throw new Error("Exactly one current workflow step expected");
  await current.getByText(label, { exact: true }).waitFor();
}
