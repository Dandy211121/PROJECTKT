import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { build } from "vite";

const folder = dirname(fileURLToPath(import.meta.url));
const root = resolve(folder, "../..");
const reference = resolve(process.env.KAORA_REFERENCE ?? join(root, "../Kaora-App"));
const referenceDist = mkdtempSync(join(tmpdir(), "kaora-reference-"));
const origins = ["http://127.0.0.1:5174", "http://127.0.0.1:5173"];
const routes = ["dashboard", "deteksi", "analisis", "monitor", "kebun", "kamera", "riwayat", "pengaturan"];
const viewports = [[1440, 900], [1280, 800], [768, 1024], [390, 844], [320, 740]];
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css",
  ".jpg": "image/jpeg", ".webp": "image/webp", ".png": "image/png", ".svg": "image/svg+xml" };
const screenshot = async (page, side, stem, fullPage = false) => {
  if (fullPage) await page.evaluate(() => window.scrollTo(0, 0));
  return page.screenshot({
    path: join(folder, side, stem + ".jpg"), type: "jpeg", quality: 80, animations: "disabled", fullPage,
  });
};
for (const side of ["reference", "integrated", "test-results"]) mkdirSync(join(folder, side), { recursive: true });

process.env.VITE_API_BASE_URL = "http://reference.kaora.test";
await build({ root: reference, configFile: false, logLevel: "error", build: { outDir: referenceDist, emptyOutDir: true } });

const counts = { Mature: 12, Immature: 5, Overmature: 2 };
const empty = { Mature: 0, Immature: 0, Overmature: 0 };
const timestamp = Math.floor(Date.now() / 1000);
const sessions = [{
  id: 1, camera_id: "cam-a", camera_name: "Kamera Kebun", block_name: "Blok A", source_type: "upload",
  total_detected_regions: 19, mature_count: 12, immature_count: 5, overmature_count: 2, created_at: timestamp,
}];
const savedSummary = {
  total_sessions: 1, total_detected_pods: 19, counts, percentages: { Mature: 63.16, Immature: 26.32, Overmature: 10.53 },
  blocks: [{ id: "A", name: "Blok A", counts }], classifier_confidence: { average: 90.4, samples: 19 },
};
const model = { ready_for_inference: true, cocoa_verifier_status: "NOT_READY", database: { status: "ready" } };
const analysis = {
  analysis_mode: "calibrated_roi", save_eligible: false,
  ensemble: { prediction: "Mature", confidence: 0.82, model_agreement: false, uncertain: true },
};

function trend(period) {
  const length = { "24h": 8, "7d": 7, "30d": 30, "6m": 6 }[period] ?? 7;
  const interval = { "24h": 10800000, "6m": 2592000000 }[period] ?? 86400000;
  return Array.from({ length }, (_, index) => ({
    bucket: new Date(Date.now() - (length - 1 - index) * interval).toISOString(),
    label: String(index * 3).padStart(2, "0") + ":00",
    counts: index === length - 1 ? counts : empty,
    sessions: index === length - 1 ? 1 : 0,
  }));
}

let mode = "available";
let inferStatus = "conditional";
let delayInference;
let frameCalls = 0;
const posted = [];
const errors = [];
const browser = await chromium.launch({
  ...(process.env.KAORA_CHROMIUM ? { executablePath: process.env.KAORA_CHROMIUM } : {}),
  headless: true,
});
const context = await browser.newContext({ locale: "id-ID", timezoneId: "Asia/Makassar", colorScheme: "light", reducedMotion: "reduce" });
await context.route("**/*", async (route) => {
  const request = route.request();
  const url = new URL(request.url());
  const headers = { "access-control-allow-origin": "*" };
  const json = (body, status = 200) => route.fulfill({ headers, json: body, status });
  if (url.origin === "http://127.0.0.1:8000") {
    if (url.pathname === "/api/v1/detect/roi") {
      posted.push(request.postDataBuffer().toString("latin1"));
      if (delayInference) await delayInference;
      return inferStatus === "error" ? json({ detail: { message: "Layanan deteksi sibuk." } }, 503) : json(analysis);
    }
    if (url.pathname === "/api/v1/detect/frame") {
      frameCalls += 1;
      return json({ counts: empty, total_detected_regions: 0, save_eligible: false });
    }
    if (url.pathname === "/") return json({ status: "online" });
    if (url.pathname.endsWith("/models/status")) return json(model);
    if (mode === "offline") return json({ detail: { code: "DATABASE_UNAVAILABLE" } }, 503);
    if (url.pathname.endsWith("/analytics/summary")) {
      return json(mode === "empty" ? {
        ...savedSummary, total_sessions: 0, total_detected_pods: 0, counts: empty, blocks: [],
        classifier_confidence: { average: null, samples: 0 },
      } : savedSummary);
    }
    if (url.pathname.endsWith("/analytics/trend")) {
      return json({ time_zone: "Asia/Makassar", trend: mode === "empty" ? [] : trend(url.searchParams.get("period")) });
    }
    if (url.pathname.endsWith("/analytics/history")) return json(mode === "empty" ? [] : sessions);
    if (url.pathname.endsWith("/cctv/cameras")) return json([]);
    return json({}, 404);
  }
  if (url.hostname === "reference.kaora.test" || (url.origin === origins[0] && url.pathname.startsWith("/api/"))) {
    if (mode === "offline") return json({ detail: "Database tidak tersedia" }, 503);
    if (url.pathname.endsWith("/models/status")) return json({ api: "ready", resnet18: "ready", cocoa_verifier: "not_ready" });
    if (url.pathname.endsWith("/detections/stats")) {
      return json({ total_detections: 0, mature_count: 0, immature_count: 0, overmature_count: 0, maturity_distribution: {} });
    }
    if (url.pathname.endsWith("/detections/trend")) return json({ total_in_range: 0, trend: [] });
    if (url.pathname.endsWith("/detections/distribution-by-block")) return json({ blocks: [] });
    if (url.pathname.endsWith("/detections")) return json({ items: [], total: 0 });
    return json({}, 404);
  }
  const axis = origins.indexOf(url.origin);
  if (axis < 0) return route.abort();
  const base = axis === 0 ? referenceDist : join(root, "dist");
  const path = url.pathname === "/" ? "/index.html" : url.pathname;
  const file = join(base, path);
  const extension = path.slice(path.lastIndexOf("."));
  if (!existsSync(file)) return route.fulfill({ status: 404, body: "" });
  return route.fulfill({ body: readFileSync(file), contentType: types[extension] ?? "application/octet-stream" });
});

const page = await context.newPage();
page.on("pageerror", (error) => errors.push(error.message));
const open = async (axis, name) => {
  await page.goto(origins[axis] + "/#" + name, { waitUntil: "networkidle" });
  await page.locator("main").waitFor();
  await page.evaluate(() => document.fonts.ready);
};
const log = [];
const test = async (name, run) => {
  try {
    await run();
    log.push({ name, status: "PASS" });
  } catch (error) {
    log.push({ name, status: "FAIL", error: error.stack });
  }
};

try {
  mode = "empty";
  const metrics = [];
  if (!process.env.KAORA_INTERACTIONS_ONLY) await test("40 perbandingan rute dan viewport, dimensi main dan footer", async () => {
    for (const [width, height] of viewports) {
      await page.setViewportSize({ width, height });
      for (const name of routes) {
        const images = [];
        for (const [axis, side] of ["reference", "integrated"].entries()) {
          await open(axis, name);
          const dimensions = await page.evaluate(() => {
            const main = document.querySelector("main");
            const footer = document.querySelector("footer");
            const card = main.querySelector(".card");
            return {
              viewport: innerWidth, documentWidth: document.documentElement.scrollWidth,
              mainWidth: Math.round(main.getBoundingClientRect().width),
              padding: getComputedStyle(main).paddingInlineStart,
              footerWidth: Math.round(footer.getBoundingClientRect().width),
              footerInsideMain: main.contains(footer),
              cardPadding: card ? getComputedStyle(card).paddingInlineStart : null,
            };
          });
          images.push(dimensions);
          await screenshot(page, side, name + "-" + width);
        }
        metrics.push({ route: name, width, height, reference: images[0], integrated: images[1] });
      }
    }
    const overflow = metrics.filter(({ integrated }) => integrated.documentWidth > integrated.viewport + 1);
    assert.deepEqual(overflow.map(({ route, width }) => [route, width]), []);
    assert.ok(metrics.every(({ integrated }) => integrated.footerWidth === integrated.viewport && !integrated.footerInsideMain));
  });
  if (metrics.length) writeFileSync(join(folder, "test-results", "dimensions.json"), JSON.stringify(metrics, null, 2));

  await test("Navigasi desktop, Kelola, status aktif, refresh, dan seluruh rute mobile", async () => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await open(1, "dashboard");
    const manage = page.getByRole("button", { name: "Kelola", exact: true });
    await manage.click();
    assert.equal(await manage.getAttribute("aria-expanded"), "true");
    await screenshot(page, "integrated", "kelola-terbuka-1440");
    await page.keyboard.press("Escape");
    assert.equal(await manage.getAttribute("aria-expanded"), "false");
    await manage.click();
    await page.getByRole("navigation").getByRole("button", { name: "Riwayat Deteksi" }).click();
    await page.waitForURL("**/#riwayat");
    await page.reload({ waitUntil: "networkidle" });
    assert.ok(await page.getByRole("heading", { name: "Riwayat Deteksi", exact: true }).isVisible());
    await page.setViewportSize({ width: 390, height: 844 });
    const navLabels = ["Dashboard", "Deteksi Kakao", "Analisis Deteksi", "Monitor Perangkat", "Kebun dan Blok", "Kamera", "Riwayat Deteksi", "Pengaturan"];
    for (const [index, name] of routes.entries()) {
      await page.getByRole("button", { name: "Menu", exact: true }).click();
      if (!index) await screenshot(page, "integrated", "menu-mobile-terbuka-390");
      await page.locator(".mob").getByRole("button", { name: navLabels[index], exact: true }).click();
      await page.waitForURL("**/#" + name);
      await page.locator("main[data-page='" + name + "']").waitFor();
      assert.equal(await page.getByRole("button", { name: "Menu", exact: true }).getAttribute("aria-expanded"), "false");
    }
  });

  await test("Data tersimpan, periode, tooltip, distribusi, tren sesi dan riwayat", async () => {
    mode = "available";
    await page.setViewportSize({ width: 1440, height: 900 });
    await open(1, "dashboard");
    assert.equal(await page.locator(".dashboard-summary .kpi").count(), 4);
    assert.ok(await page.getByRole("img", { name: "Grafik tren kematangan kakao" }).isVisible());
    assert.ok(await page.locator(".dashboard-distribution-chart").getByText("Blok A").isVisible());
    for (const [label, period] of [["24 Jam", "24h"], ["30 Hari", "30d"], ["6 Bulan", "6m"], ["7 Hari", "7d"]]) {
      const response = page.waitForResponse((res) => new URL(res.url()).searchParams.get("period") === period);
      await page.getByRole("tab", { name: label }).click();
      await response;
      await page.getByRole("img", { name: "Grafik tren kematangan kakao" }).waitFor();
    }
    await page.locator(".chart svg rect").hover({ position: { x: 30, y: 40 } });
    assert.ok(await page.locator(".chart .tip").isVisible());
    await screenshot(page, "integrated", "dashboard-data-1440", true);
    await open(1, "analisis");
    assert.ok(await page.getByText("90,4%").isVisible());
    assert.equal(await page.locator(".phase3e-trend-column i").count(), 1);
    await page.getByLabel("Periode").selectOption("6 Bulan");
    await page.waitForFunction(() => document.querySelectorAll(".phase3e-trend-column").length === 6);
    await screenshot(page, "integrated", "analisis-data-1440", true);
    await open(1, "riwayat");
    assert.ok(await page.getByRole("cell", { name: "Kamera Kebun" }).isVisible());
    await page.getByLabel("Kematangan").selectOption("Overmature");
    assert.ok(await page.getByText("Menampilkan 1 dari 1 sesi terbaru.").isVisible());
    await open(1, "kebun");
    assert.ok(await page.getByRole("heading", { name: "Blok A" }).isVisible());
  });

  await test("Koneksi database gagal, lalu Coba Lagi memuat hasil", async () => {
    mode = "offline";
    await open(1, "dashboard");
    assert.equal(await page.getByRole("alert").count(), 4);
    await screenshot(page, "integrated", "dashboard-database-offline-1440", true);
    mode = "available";
    await page.locator(".dashboard-summary").getByRole("button", { name: "Coba Lagi" }).click();
    await page.locator(".dashboard-summary .kpi").first().waitFor();
  });

  const originalPhoto = readFileSync(join(reference, "backend/storage/uploads/2026/11/27/bd4b5fc9-33a7-4017-b2c9-e00f05b616a4.jpg"));
  const picture = async (width, height) => Buffer.from(await page.evaluate(async ({ input, width, height }) => {
    const photo = new Image();
    photo.src = "data:image/jpeg;base64," + input;
    await photo.decode();
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const scale = Math.max(width / photo.width, height / photo.height);
    canvas.getContext("2d").drawImage(photo, (width - photo.width * scale) / 2, (height - photo.height * scale) / 2,
      photo.width * scale, photo.height * scale);
    return canvas.toDataURL("image/png").split(",")[1];
  }, { input: originalPhoto.toString("base64"), width, height }), "base64");

  await test("Pratinjau potret pada Kaora-App sebagai pembanding kalibrasi", async () => {
    await page.setViewportSize({ width: 390, height: 844 });
    await open(0, "deteksi");
    await page.locator("input[type=file]").setInputFiles({
      name: "kakao-portrait.png", mimeType: "image/png", buffer: await picture(500, 800),
    });
    await page.getByAltText("Preview sampel buah kakao").waitFor();
    await screenshot(page, "reference", "kalibrasi-potret-390", true);
  });

  await test("Unggah, validasi tipe dan isi gambar, serta ganti foto", async () => {
    await open(1, "deteksi");
    const input = page.locator("input[type=file]");
    await input.setInputFiles({ name: "invalid.txt", mimeType: "text/plain", buffer: Buffer.from("invalid") });
    await page.getByText("Pilih berkas gambar JPG, PNG, atau WebP.").waitFor();
    await input.setInputFiles({ name: "broken.png", mimeType: "image/png", buffer: Buffer.from("invalid") });
    await page.getByText("Gambar tidak dapat dibuka.").waitFor();
    await input.setInputFiles({ name: "kakao.jpg", mimeType: "image/jpeg", buffer: originalPhoto });
    await page.locator(".cal-guide-box").waitFor();
    const initial = await page.locator(".ai-frame-img").getAttribute("src");
    const chooser = page.waitForEvent("filechooser");
    await page.getByRole("button", { name: "Ganti Foto" }).click();
    await (await chooser).setFiles({ name: "pengganti.png", mimeType: "image/png", buffer: await picture(600, 450) });
    await page.waitForFunction((initial) => document.querySelector(".ai-frame-img").src !== initial, initial);
  });

  const drag = async (selector, dx, dy) => {
    const target = page.locator(selector);
    await target.scrollIntoViewIfNeeded();
    const rect = await target.boundingBox();
    const hit = await page.evaluate(({ x, y, selector }) => Boolean(document.elementFromPoint(x, y)?.closest(selector)),
      { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2, selector });
    assert.ok(hit, selector + " berada di luar viewport atau tertutup");
    await page.mouse.move(rect.x + rect.width / 2, rect.y + rect.height / 2);
    await page.mouse.down();
    await page.mouse.move(rect.x + rect.width / 2 + dx, rect.y + rect.height / 2 + dy, { steps: 4 });
    await page.mouse.up();
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  };
  for (const [name, width, height] of [["landscape", 800, 500], ["portrait", 500, 800], ["square", 720, 720]]) {
    await test("Kalibrasi dan kontrak multipart ROI " + name, async () => {
      await page.setViewportSize({ width: 1440, height: 900 });
      await open(1, "deteksi");
      await page.locator("input[type=file]").setInputFiles({
        name: "kakao-" + name + ".png", mimeType: "image/png", buffer: await picture(width, height),
      });
      const guide = page.locator(".cal-guide-box");
      await guide.waitFor();
      const initial = await guide.evaluate((el) => [el.style.left, el.style.top, el.style.width]);
      await drag(".cal-guide-box", 15, 12);
      assert.notDeepEqual(await guide.evaluate((el) => [el.style.left, el.style.top, el.style.width]), initial);
      await drag(".cal-resize-handle", -16, -16);
      let size = await guide.evaluate((el) => [el.offsetWidth, el.offsetHeight]);
      assert.ok(size[0] < parseInt(initial[2]), JSON.stringify({ initial, size }));
      await drag(".cal-resize-edge-x", 22, 0);
      const wider = await guide.evaluate((el) => [el.offsetWidth, el.offsetHeight]);
      assert.ok(wider[0] > size[0] && wider[1] === size[1], JSON.stringify({ size, wider }));
      await drag(".cal-resize-edge-y", 0, -12);
      size = await guide.evaluate((el) => [el.offsetWidth, el.offsetHeight]);
      assert.ok(size[0] === wider[0] && size[1] < wider[1]);
      await page.getByRole("button", { name: "Reset Bingkai" }).click();
      assert.deepEqual(await guide.evaluate((el) => [el.style.left, el.style.top, el.style.width]), initial);
      await drag(".cal-resize-edge-x", -160, 0);
      const image = page.getByAltText("Pratinjau kalibrasi buah kakao");
      const minimum = await image.evaluate((el) => Math.ceil(80 * el.width / el.naturalWidth));
      assert.ok((await guide.boundingBox()).width >= minimum - 1);
      await drag(".cal-guide-box", 500, 300);
      await page.setViewportSize({ width: 390, height: 844 });
      await page.waitForTimeout(100);
      const box = await guide.boundingBox();
      const viewportImage = await image.boundingBox();
      const values = [(box.x - viewportImage.x) / viewportImage.width, (box.y - viewportImage.y) / viewportImage.height,
        box.width / viewportImage.width, box.height / viewportImage.height];
      assert.ok(Math.min(...values) >= -0.006 && values[0] + values[2] <= 1.006 && values[1] + values[3] <= 1.006);
      if (name === "portrait") await screenshot(page, "integrated", "kalibrasi-potret-390", true);
      const before = posted.length;
      await page.getByRole("button", { name: "Konfirmasi & Analisis" }).click();
      await page.getByText("Hasil maturitas bersyarat", { exact: true }).waitFor();
      assert.equal(posted.length, before + 1);
      for (const [index, field] of ["x", "y", "width", "height"].entries()) {
        const match = posted.at(-1).match(new RegExp('name="roi_' + field + '"\\r\\n\\r\\n([^\\r]+)'));
        assert.ok(match && Math.abs(Number(match[1]) - values[index]) < 0.006, field + " = " + match?.[1]);
      }
      assert.ok(await page.getByRole("button", { name: "Simpan Hasil Deteksi" }).isDisabled());
      assert.ok(await page.getByText(/Model maturity tidak sepakat/).isVisible());
      assert.ok(await page.getByText(/Hasil ditandai tidak pasti/).isVisible());
      if (name === "portrait") await screenshot(page, "integrated", "hasil-kondisional-390", true);
    });
  }

  await test("Pengiriman ganda, kegagalan API, hasil lama dan akses sliding window", async () => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await open(1, "deteksi");
    await page.locator("input[type=file]").setInputFiles({ name: "kakao.jpg", mimeType: "image/jpeg", buffer: originalPhoto });
    await page.locator(".cal-guide-box").waitFor();
    const before = posted.length;
    let release;
    delayInference = new Promise((resolve) => { release = resolve; });
    inferStatus = "error";
    await page.getByRole("button", { name: "Konfirmasi & Analisis" }).evaluate((button) => { button.click(); button.click(); });
    await page.getByText(/Memproses|Menganalisis/).first().waitFor();
    await screenshot(page, "integrated", "deteksi-memproses-1280");
    release();
    delayInference = null;
    await page.getByText(/Layanan deteksi sibuk/).waitFor();
    assert.equal(posted.length, before + 1);
    await screenshot(page, "integrated", "deteksi-error-1280");
    await page.getByRole("button", { name: "Kalibrasi Ulang" }).click();
    assert.equal(await page.getByText(/Layanan deteksi sibuk/).count(), 0);
    await page.getByText("Analisis eksperimental", { exact: true }).click();
    await page.getByRole("button", { name: "Pindai Seluruh Foto" }).click();
    await page.getByRole("heading", { name: "Hasil Deteksi AI" }).waitFor();
    assert.equal(frameCalls, 1);
    assert.ok(await page.getByRole("button", { name: "Simpan Hasil Deteksi" }).isDisabled());
    inferStatus = "conditional";
  });
  await test("Tanpa exception JavaScript pada halaman yang diuji", () => assert.deepEqual(errors, []));
} finally {
  await browser.close();
  writeFileSync(join(folder, "test-results", "browser.json"), JSON.stringify(log, null, 2));
  for (const entry of log) console.log(entry.status + " " + entry.name + (entry.error ? "\n" + entry.error : ""));
  if (log.some((entry) => entry.status === "FAIL")) process.exitCode = 1;
}
