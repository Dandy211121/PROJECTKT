import assert from "node:assert/strict";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve, extname } from "node:path";
import { chromium } from "playwright";

const dist = resolve("dist");
const origin = "http://127.0.0.1:5173";
const api = "http://127.0.0.1:8000";
const photo = readFileSync("../Kaora-App/backend/storage/uploads/2026/11/27/bd4b5fc9-33a7-4017-b2c9-e00f05b616a4.jpg");
const browser = await chromium.launch({ headless: true, executablePath: process.env.KAORA_CHROMIUM });
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });
const page = await context.newPage();
const errors = [];
const submits = [];
let accepted = false;
let release;
let failure = false;
let persistence = false;
const saves = [];
page.on("pageerror", (error) => errors.push(String(error)));

const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css",
  ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp" };
await context.route("**/*", async (route) => {
  const url = new URL(route.request().url());
  if (url.origin === api) {
    const reply = (json, status = 200) => route.fulfill({ json, status, headers: { "access-control-allow-origin": "*" } });
    if (url.pathname === "/") return reply({ status: "online" });
    if (url.pathname.endsWith("/models/status")) return reply({ ready_for_inference: true, centroids_ready: true, database: { status: "unavailable" } });
    if (url.pathname.endsWith("/detect/frame")) {
      submits.push({ query: url.search, body: route.request().postDataBuffer().toString("latin1") });
      if (release) await release;
      if (failure) return reply({ detail: { message: "Pipeline deteksi belum siap." } }, 503);
      const detection = { id: 1, prediction: "Mature", confidence: 92, type: "ripe",
        box_normalized: { left: "10%", top: "20%", width: "25%", height: "30%" } };
      return reply({ total_detected_regions: Number(accepted), detections: accepted ? [detection] : [],
        counts: { Mature: Number(accepted), Immature: 0, Overmature: 0 }, save_eligible: accepted,
        result_validity: accepted ? "ACCEPTED_DETECTIONS" : "NO_CANDIDATES", persistence_available: persistence,
        result_id: accepted && persistence ? "A".repeat(32) : undefined });
    }
    if (url.pathname === "/api/v1/results/save") {
      saves.push(route.request().postDataJSON());
      if (release) await release;
      if (saves.length === 1) return reply({ detail: { message: "Database belum tersedia. Coba lagi." } }, 503);
      return reply({ session_id: 82 });
    }
    return reply({ detail: { message: "Database belum tersedia." } }, 503);
  }
  if (url.origin !== origin) return route.abort();
  const file = join(dist, url.pathname === "/" ? "index.html" : url.pathname);
  return existsSync(file)
    ? route.fulfill({ body: readFileSync(file), contentType: types[extname(file)] })
    : route.fulfill({ status: 404 });
});

const results = [];
const test = async (name, callback) => {
  try { await callback(); results.push({ name, status: "PASS" }); }
  catch (error) { results.push({ name, status: "FAIL", error: error.message }); }
};
const visit = (route) => page.goto(origin + "/#" + route);
const choose = (payload = { name: "kakao.jpg", mimeType: "image/jpeg", buffer: photo }) =>
  page.locator('input[type="file"]').setInputFiles(payload);
const drag = async (selector, dx, dy) => {
  const item = page.locator(selector);
  await item.scrollIntoViewIfNeeded();
  const box = await item.boundingBox();
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx, y + dy, { steps: 5 });
  await page.mouse.up();
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
};

try {
  await test("Delapan rute dan footer pada layar desktop dan mobile", async () => {
    for (const width of [1440, 390, 320]) {
      await page.setViewportSize({ width, height: 900 });
      for (const route of ["dashboard", "deteksi", "analisis", "monitor", "kebun", "kamera", "riwayat", "pengaturan"]) {
        await visit(route);
        await page.locator(`main[data-page="${route}"]`).waitFor();
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
        assert.equal((await page.locator("footer").boundingBox()).width, width);
      }
    }
  });
  await test("Unggahan invalid, reset dan penggantian gambar", async () => {
    await visit("deteksi");
    await choose({ name: "rusak.jpg", mimeType: "image/jpeg", buffer: Buffer.from("rusak") });
    await page.getByText("Gambar tidak dapat dibuka.").waitFor();
    await choose();
    await page.locator(".cal-guide-box").waitFor();
    const first = await page.locator(".ai-frame-img").getAttribute("src");
    await choose();
    await page.waitForFunction((first) => document.querySelector(".ai-frame-img")?.getAttribute("src") !== first, first);
    await page.getByRole("button", { name: "Reset Bingkai" }).click();
  });
  await test("Drag dan resize kalibrasi, payload otomatis, pengiriman ganda, hasil dan guard simpan", async () => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await visit("deteksi");
    await choose();
    const guide = page.locator(".cal-guide-box");
    await guide.waitFor();
    const before = await guide.getAttribute("style");
    await drag(".cal-guide-box", 18, 12);
    await drag(".cal-resize-edge-x", 19, 0);
    await drag(".cal-resize-edge-y", 0, 16);
    await drag(".cal-resize-handle", -12, -12);
    assert.notEqual(await guide.getAttribute("style"), before);
    const preview = await page.locator(".ai-frame-img").boundingBox();
    const selection = await guide.boundingBox();
    accepted = true;
    let finish;
    release = new Promise((done) => { finish = done; });
    await page.getByRole("button", { name: "Konfirmasi & Analisis" }).evaluate((button) => { button.click(); button.click(); });
    await page.getByRole("heading", { name: "Memindai Foto Kakao" }).waitFor();
    finish();
    release = null;
    await page.getByText("kandidat buah", { exact: true }).waitFor();
    assert.equal(submits.length, 1);
    const request = submits[0];
    assert.equal(request.query, "");
    const expected = { x: (selection.x - preview.x) / preview.width, y: (selection.y - preview.y) / preview.height,
      width: selection.width / preview.width, height: selection.height / preview.height };
    for (const [field, value] of Object.entries(expected)) {
      const actual = Number(request.body.match(new RegExp('name="roi_' + field + '"\\r\\n\\r\\n([^\\r]+)'))?.[1]);
      assert.ok(Math.abs(actual - value) <= 0.005, field + " " + actual + " != " + value);
    }
    assert.ok(await page.getByRole("button", { name: "Simpan Hasil Deteksi" }).isDisabled());
    await page.screenshot({ path: process.env.KAORA_SCREENSHOT_OUTPUT || "artifacts/phase6/deteksi-desktop.jpg", type: "jpeg", fullPage: true });
  });
  await test("Pindai dengan ukuran bawaan, nol kandidat, dan kegagalan API", async () => {
    await page.getByRole("button", { name: "Kalibrasi Ulang" }).click();
    accepted = false;
    await page.getByRole("button", { name: "Pindai dengan Ukuran Bawaan" }).click();
    await page.getByText("Tidak ada kandidat yang lolos").waitFor();
    assert.ok(!submits.at(-1).body.includes("roi_width"));
    await page.getByRole("button", { name: "Kalibrasi Ulang" }).click();
    failure = true;
    await page.getByRole("button", { name: "Pindai dengan Ukuran Bawaan" }).click();
    await page.getByText("Pipeline deteksi belum siap.").waitFor();
    assert.deepEqual(errors, []);
  });
  await test("Simpan eksplisit, cegah klik ganda, ulangi kegagalan, tampilkan ID sesi", async () => {
    await page.getByRole("button", { name: "Kalibrasi Ulang" }).click();
    failure = false;
    accepted = true;
    persistence = true;
    await page.getByRole("button", { name: "Pindai dengan Ukuran Bawaan" }).click();
    const save = page.getByRole("button", { name: "Simpan Hasil Deteksi" });
    await save.waitFor();
    assert.equal(saves.length, 0);
    let finish;
    release = new Promise((done) => { finish = done; });
    await save.evaluate((button) => { button.click(); button.click(); });
    await page.getByRole("button", { name: "Menyimpan…" }).waitFor();
    finish();
    release = null;
    await page.getByRole("alert").filter({ hasText: "Database belum tersedia. Coba lagi." }).waitFor();
    assert.deepEqual(saves, [{ result_id: "A".repeat(32) }]);
    await save.click();
    await page.getByRole("status").filter({ hasText: "Hasil tersimpan pada sesi #82." }).waitFor();
    assert.equal(saves.length, 2);
    assert.ok(await save.isDisabled());
  });
} finally {
  await browser.close();
  writeFileSync(process.env.KAORA_BROWSER_OUTPUT || "artifacts/phase6/browser.json", JSON.stringify(results, null, 2));
  results.forEach(({ name, status, error }) => console.log(status, name, error || ""));
  if (results.some(({ status }) => status === "FAIL")) process.exitCode = 1;
}
