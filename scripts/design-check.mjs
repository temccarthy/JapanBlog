// Design verification for the impeccable redesign (specs/redesign-handoff.md).
// Logs in to the E2E dev server as the reader and either screenshots the key
// reader pages or runs the impeccable detector on them. Read-only: it never
// writes to the app or the database.
//
// Needs scripts/run-e2e-dev.sh running on :3100 with the mock seed loaded
// (npx tsx scripts/seed-e2e-mock.ts). Uses Playwright's bundled Chromium, so
// no separate Chrome install is needed. The "scan" mode also needs the
// impeccable skill installed locally (it's gitignored):
//   npx impeccable@4.13.2 install --providers=claude --project --no-hooks
//
//   node scripts/design-check.mjs shots <outDir> [--large-text]
//   node scripts/design-check.mjs scan  <out.json>
//
// Pages are found by the mock posts' titles, not hard-coded ids, because
// the seed generates new ids every time it runs.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { chromium } from "@playwright/test";

const BASE = "http://localhost:3100";
const READER_PASSWORD = "e2e-test-reader-password"; // tests/e2e/fixtures.ts
const IMPECCABLE = ".claude/skills/impeccable/scripts/impeccable";
const CDP_PORT = 9333;
const VIEWPORTS = { phone: { width: 390, height: 664 }, desktop: { width: 1280, height: 720 } };
const TITLES = {
  "post-long": "Three months in: the honest update",
  "post-photos": "Weekend on the Gotō Islands",
};

const [mode, out, ...flags] = process.argv.slice(2);
if (!["shots", "scan"].includes(mode) || !out) {
  console.error("usage: node scripts/design-check.mjs shots <outDir> [--large-text] | scan <out.json>");
  process.exit(1);
}
if (mode === "scan" && !existsSync(IMPECCABLE)) {
  console.error(`impeccable isn't installed (${IMPECCABLE} missing); see the header of this file.`);
  process.exit(1);
}

const browser = await chromium.launch({
  headless: true,
  args: mode === "scan" ? [`--remote-debugging-port=${CDP_PORT}`] : [],
});
try {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await page.goto(`${BASE}/login`);
  await page.fill('input[name="password"]', READER_PASSWORD);
  await Promise.all([page.waitForURL((u) => !u.pathname.startsWith("/login")), page.keyboard.press("Enter")]);

  // Resolve mock post/gallery ids by title from the list pages.
  const hrefFor = async (listPath, text) => {
    await page.goto(BASE + listPath, { waitUntil: "networkidle" });
    const href = await page.evaluate((t) => [...document.querySelectorAll("a[href]")].find((a) => a.textContent.includes(t))?.getAttribute("href"), text);
    if (!href) throw new Error(`No link containing "${text}" on ${listPath}; is the mock seed loaded?`);
    return href;
  };
  const PAGES = [
    ["login", "/login"],
    ["home", "/"],
    ["post-long", await hrefFor("/", TITLES["post-long"])],
    ["post-photos", await hrefFor("/", TITLES["post-photos"])],
    ["galleries", "/galleries"],
    ["about", "/about"],
  ];

  if (mode === "shots") {
    mkdirSync(out, { recursive: true });
    const scale = flags.includes("--large-text") ? 150 : 100;
    for (const [vpName, vp] of Object.entries(VIEWPORTS)) {
      await page.setViewportSize(vp);
      for (const [name, p] of PAGES) {
        if (name === "login") continue; // logged in; /login redirects
        await page.goto(BASE + p, { waitUntil: "networkidle" });
        await page.evaluate((s) => { document.documentElement.style.fontSize = s + "%"; }, scale);
        await page.evaluate(() => document.fonts.ready);
        await page.waitForTimeout(300);
        const file = path.join(out, `${vpName}-${name}${scale !== 100 ? "-" + scale : ""}.png`);
        await page.screenshot({ path: file, fullPage: true });
        console.log(file);
      }
    }
  } else {
    const results = {};
    for (const [vpName, vp] of Object.entries(VIEWPORTS)) {
      // A fresh logged-out context for /login, the logged-in one for the rest.
      for (const [name, p] of PAGES) {
        const target = name === "login" ? await (await browser.newContext()).newPage() : page;
        await target.setViewportSize(vp);
        await target.goto(BASE + p, { waitUntil: "networkidle" });
        await target.waitForTimeout(400);
        let raw;
        try {
          raw = execFileSync(IMPECCABLE, ["detect", "--json", "--cdp", String(CDP_PORT), "--target", BASE + p], { encoding: "utf8" });
        } catch (e) {
          raw = e.stdout || String(e); // exit 2 means "findings", not failure
        }
        if (name === "login") await target.close();
        let findings;
        try { findings = JSON.parse(raw); } catch { findings = [{ antipattern: "scan-error", snippet: raw.slice(0, 300) }]; }
        results[`${vpName}:${name}`] = findings;
        console.log(`${vpName.padEnd(8)} ${name.padEnd(12)} ${findings.length ? findings.map((f) => f.antipattern).join(", ") : "clean"}`);
      }
    }
    writeFileSync(out, JSON.stringify(results, null, 1));
    const total = Object.values(results).reduce((n, a) => n + a.length, 0);
    console.log(`total findings: ${total} -> ${out}`);
  }
} finally {
  await browser.close();
}
