import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { createServer } from "node:net";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

async function reservePort() {
  const server = createServer();
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "localhost", () => {
      const { port } = server.address();
      server.close((error) => (error ? reject(error) : resolve(port)));
    });
  });
}

export async function runNewsletterBrowser({
  locale,
  width,
  email,
  forward,
  getLinks,
}) {
  const port = await reservePort();
  const origin = `http://localhost:${port}`;
  const root = fileURLToPath(new URL("../../", import.meta.url));
  const server = execFile(
    process.execPath,
    [
      "node_modules/next/dist/bin/next",
      "start",
      "--hostname",
      "localhost",
      "--port",
      String(port),
    ],
    {
      cwd: root,
      env: {
        ...process.env,
        NODE_ENV: "production",
        NEXT_TELEMETRY_DISABLED: "1",
      },
    },
    () => {},
  );
  let browser;
  try {
    await new Promise((resolve, reject) => {
      const deadline = setTimeout(
        () => reject(new Error("Newsletter browser server did not start")),
        15_000,
      );
      server.once("exit", (code) => {
        clearTimeout(deadline);
        reject(new Error(`Owned newsletter browser server exited: ${code}`));
      });
      server.stdout.on("data", (data) => {
        if (String(data).includes("Ready in")) {
          clearTimeout(deadline);
          resolve();
        }
      });
    });
    browser = await chromium.launch({ headless: true });
    const context = await browser.newContext({
      viewport: { width, height: 900 },
      serviceWorkers: "block",
    });
    const page = await context.newPage();
    const requests = [];
    const external = [];
    await context.route("**/*", async (route) => {
      const request = route.request();
      const url = new URL(request.url());
      if (url.origin === origin) return route.continue();
      if (
        url.origin !== "http://127.0.0.1:9" ||
        !url.pathname.startsWith("/v1/public/newsletter/")
      ) {
        external.push(url.origin);
        return route.abort();
      }
      const headers = {
        "access-control-allow-origin": origin,
        "access-control-allow-methods": "POST, OPTIONS",
        "access-control-allow-headers":
          request.headers()["access-control-request-headers"] ?? "",
      };
      if (request.method() === "OPTIONS")
        return route.fulfill({ status: 204, headers });
      assert.equal(request.method(), "POST");
      assert.equal(request.headers().cookie, undefined);
      requests.push(url.pathname);
      const result = await forward(
        url.pathname,
        request.postDataJSON(),
        locale,
      );
      return route.fulfill({
        status: result.status,
        headers,
        json: result.body,
      });
    });

    const isArabic = locale === "ar";
    await page.goto(`${origin}${isArabic ? "/ar" : ""}/contact`);
    const form = page.getByRole("form", {
      name: isArabic ? "النشرة البريدية" : "Newsletter",
      exact: true,
    });
    await form.getByRole("textbox").fill(email);
    await form.getByRole("button").click();
    await page
      .getByRole("status")
      .filter({ hasText: isArabic ? /راجع بريدك/ : /Check your inbox/ })
      .waitFor();
    assert.deepEqual(requests, ["/v1/public/newsletter/subscriptions"]);

    const links = await getLinks(email);
    const visit = (link) => {
      const url = new URL(link);
      return page.goto(origin + url.pathname + url.hash);
    };
    external.length = 0;
    await visit(links.confirmUrl);
    const confirm = page.getByRole("button", {
      name: isArabic ? "تأكيد الاشتراك" : "Confirm subscription",
      exact: true,
    });
    await confirm.waitFor();
    assert.equal(requests.length, 1);
    await confirm.click();
    await page
      .getByRole("status")
      .filter({
        hasText: isArabic ? /تم تأكيد اشتراكك/ : /subscription is confirmed/,
      })
      .waitFor();
    assert.equal(new URL(page.url()).hash, "");
    await visit(links.unsubscribeUrl);
    const unsubscribe = page.getByRole("button", {
      name: isArabic ? "إلغاء الاشتراك" : "Unsubscribe",
      exact: true,
    });
    await unsubscribe.waitFor();
    const inheritedTracker = page.waitForEvent("requestfailed", {
      predicate: (request) =>
        request.url() === "https://helpdesk.cash-vio.com/packs/js/sdk.js",
    });
    await page.evaluate(() => {
      const script = document.createElement("script");
      script.src = "https://helpdesk.cash-vio.com/packs/js/sdk.js";
      document.head.append(script);
    });
    await inheritedTracker;
    assert.ok(external.includes("https://helpdesk.cash-vio.com"));
    // Account for the deliberately inherited tracker separately. No later
    // action-page navigation may load the real deferred Helpdesk tracker.
    external.length = 0;
    // Leave through the real client navigation, then return through history:
    // the unused action token must not survive in either direction.
    await page.locator("header a").first().click();
    await page.waitForURL((url) =>
      ["/", "/ar"].includes(new URL(url).pathname),
    );
    await page.evaluate(() => window.history.back());
    await page.waitForURL(/\/newsletter\/unsubscribe/);
    assert.equal(
      new URL(page.url()).pathname,
      `${isArabic ? "/ar" : ""}/newsletter/unsubscribe`,
    );
    assert.equal(new URL(page.url()).hash, "");
    assert.equal(await unsubscribe.isDisabled(), true);
    await visit(links.unsubscribeUrl);
    await unsubscribe.click();
    await page
      .getByRole("status")
      .filter({
        hasText: isArabic
          ? /تمت معالجة طلب إلغاء الاشتراك/
          : /processed your unsubscribe/,
      })
      .waitFor();
    assert.deepEqual(requests, [
      "/v1/public/newsletter/subscriptions",
      "/v1/public/newsletter/confirm",
      "/v1/public/newsletter/unsubscribe",
    ]);
    assert.equal(
      await page.locator("html").getAttribute("dir"),
      isArabic ? "rtl" : "ltr",
    );
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
      true,
    );
    assert.ok(!external.includes("https://helpdesk.cash-vio.com"));
  } finally {
    await browser?.close();
    if (server.exitCode === null) server.kill();
  }
}
