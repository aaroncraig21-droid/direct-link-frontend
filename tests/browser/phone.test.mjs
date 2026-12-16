/** Replay the standalone rehearsal without a live server or an installed test account. */
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFile } from "node:fs/promises";
import { before, after, test } from "node:test";
import { createHash } from "node:crypto";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { execFileSync } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";

const { chromium } = createRequire(import.meta.url)("playwright-core");
const url = "https://phone.example.test/rehearsal";
const button = (p, name) => p.getByRole("button", { name, exact: true });
const radio = (p, name) => p.getByRole("radio", { name, exact: true });
const text = (p, value) => p.getByText(value, { exact: true }).waitFor();
let html;
let browser;
let scratch;
before(async () => {
    let path = process.env.DLS_PHONE_FILE;
    if (!path) {
        scratch = await mkdtemp(join(tmpdir(), "dls-test-"));
        path = join(scratch, "phone.html");
        execFileSync(process.execPath, ["tests/phone/build.mjs", path]);
    }
    html = await readFile(path, "utf8");
    const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
    assert.equal(scripts.length, 1);
    assert.ok(html.includes("sha256-" + createHash("sha256").update(scripts[0][1]).digest("base64")));
    assert.ok(html.includes("connect-src 'none'"));
    browser = await chromium.launch({ channel: "chrome", headless: true });
});
after(async () => {
    await browser?.close();
    if (scratch) await rm(scratch, { recursive: true, force: true });
});

async function fits(page, width) {
    const issues = await page.evaluate(w => {
        const failures = [];
        const root = document.documentElement;
        if (root.clientWidth !== w || root.scrollWidth > w + 1) failures.push([root.clientWidth, root.scrollWidth, w]);
        for (const el of document.querySelectorAll("button,select,textarea,label:has(input[type=radio])")) {
            const rect = el.getBoundingClientRect();
            if (!rect.width || !rect.height) continue;
            if (rect.left < -1 || rect.right > w + 1 || rect.height < 43.5) {
                failures.push([el.tagName, Math.round(rect.left), Math.round(rect.right), Math.round(rect.height)]);
            }
        }
        return failures;
    }, width);
    assert.deepEqual(issues, []);
}

for (const [width, height] of [[320, 690], [360, 780], [384, 824], [412, 915]]) {
    test(width + "px • seven offline exercises, touch, rotation, reduced height and reset", async t => {
        const context = await browser.newContext({
            viewport: { width, height }, isMobile: true, hasTouch: true, serviceWorkers: "block",
        });
        context.setDefaultTimeout(6000);
        const errors = [];
        t.after(async () => { await context.close(); assert.deepEqual(errors, []); });
        await context.route("**/*", route => {
            if (route.request().url() === url && route.request().isNavigationRequest()) {
                return route.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: html });
            }
            errors.push("Unexpected request outside the exercise");
            return route.abort();
        });
        const page = await context.newPage();
        page.on("pageerror", err => errors.push(err.message));
        page.on("console", msg => { if (msg.type() === "error") errors.push(msg.text().slice(0, 100)); });
        await page.goto(url);
        const content = page.locator(".ph-content");
        const next = () => button(page, "Mark passed").tap();
        const reopen = () => button(page, "Reopen exercise").tap();
        await content.getByText(/closed pilot/).waitFor();
        await text(content, "One Sample · Yea");
        assert.equal(await content.locator("dd").count(), 0);
        await fits(page, width);
        await content.getByRole("link").tap();
        await text(page, "Fictional roll call");
        await button(page, "Close").tap();
        assert.equal(page.url(), url);
        await next();
        await text(content, "53.8%");
        await button(content, "Current responses").tap();
        await text(content, "statewide participants now");
        assert.deepEqual((await content.locator("dd").allTextContents()).slice(0, 3), ["8", "5", "2"]);
        await text(content, "53.8%");
        await fits(page, width);
        await page.setViewportSize({ width: height, height: width });
        await text(content, "46.2%");
        await fits(page, height);
        await page.setViewportSize({ width, height });
        await next();
        await button(content, "Current responses").tap();
        await content.getByText(/District counts stay hidden/).waitFor();
        assert.deepEqual(await content.locator("dd").allTextContents(), ["6", "0", "0"]);
        await fits(page, width);
        await next();
        await text(content, "Your saved position: Support.");
        await button(content, "Oppose").tap();
        await button(content, "Update my position").tap();
        await text(content, "Your saved position: Oppose.");
        await text(content, "77.8% aligned");
        await fits(page, width);
        await reopen();
        await text(content, "Your saved position: Oppose.");
        await next();
        const note = content.getByRole("textbox");
        await radio(content, "Yes").tap();
        await note.tap();
        await page.setViewportSize({ width, height: 344 });
        await note.fill("Keep the weekend route. " + "x".repeat(94));
        await fits(page, width);
        await button(content, "Submit response").tap();
        await content.getByText(/Practice interruption/).waitFor();
        assert.match(await note.inputValue(), /^Keep the weekend/);
        await page.setViewportSize({ width, height });
        await button(content, "Submit response").tap();
        await text(content, "Response saved");
        await fits(page, width);
        await button(content, "Edit response").tap();
        await radio(content, "No").tap();
        await note.fill("");
        await button(content, "Save changes").tap();
        await text(content, "Skipped");
        await reopen();
        await text(content, "No");
        await text(content, "Skipped");
        await next();
        await button(content, "Write office update").tap();
        await radio(content, "No").tap();
        await note.fill("A later final transfer would help weekend riders.");
        await button(content, "Preview update").tap();
        await button(content, "Publish office update").tap();
        await button(content, "Retry publication").waitFor();
        await fits(page, width);
        await button(content, "Retry publication").tap();
        await text(content, "Your office update is published.");
        assert.equal(await content.getByText(/Revision 1/).count(), 1);
        await next();
        const samples = page.getByLabel("Sample outside the closed pilot");
        for (const [sample, totals, score] of [
            ["4", [], null], ["5", ["5", "3", "1", "1"], "75% aligned"],
            ["6", ["6", "4", "1", "1"], "80% aligned"], ["late", ["5", "3", "1", "1"], null],
        ]) {
            await samples.selectOption(sample);
            await text(content, "Fixture Member · Yea");
            await text(content, score ?? "Alignment requires at least 5 district participants before the vote.");
            assert.deepEqual(await content.locator("dd").allTextContents(), totals);
            if (!score) assert.doesNotMatch(await content.innerText(), /% aligned/);
            await fits(page, width);
        }
        await content.getByRole("link", { name: "View House Clerk roll call" }).tap();
        await text(page, "House · Fixture Member voted Yea.");
        await button(page, "Close").tap();
        await button(page, "Flag issue").tap();
        await text(page, "7 of 7 reviewed · 1 flagged");
        await next();
        await text(page, "7 of 7 reviewed · 0 flagged");
        await button(page, "Start over").tap();
        await button(page, "Clear practice data").tap();
        await text(page, "0 of 7 reviewed · 0 flagged");
        await page.locator("#exercise").selectOption("4");
        await button(content, "Submit response").waitFor();
        assert.equal(await note.inputValue(), "");
        assert.equal(await page.evaluate(() => window.localStorage.length + window.sessionStorage.length), 0);
    });
}
