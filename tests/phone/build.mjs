/** Build the same components as the Next app with a fixed, offline practice API. */
import { createHash } from "node:crypto";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import postcss from "postcss";
import tailwindcss from "tailwindcss";
import autoprefixer from "autoprefixer";
const load = createRequire(import.meta.url);
const { webpack } = load("next/dist/compiled/webpack/webpack");
const { minify } = load("next/dist/compiled/terser");
const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "../..");
const file = resolve(process.argv[2] || "DLS-Phone-Rehearsal.html");
const temp = await mkdtemp(join(tmpdir(), "dls-offline-"));
const read = p => readFile(p, "utf8");

try {
    const compiler = webpack({
        mode: "production", context: root, devtool: false, target: "web",
        entry: join(here, "view.jsx"), output: { path: temp, filename: "phone.js" },
        resolve: { extensions: [".js", ".jsx", ".ts", ".tsx", ".mjs", ".json"], alias: {
            "@/lib/api$": join(here, "practice.mjs"), "next/link$": join(here, "link.jsx"), "@": root,
        } },
        module: { rules: [
            { test: /\.(tsx?|jsx)$/, exclude: /node_modules/, use: join(here, "transpile.cjs") },
            { test: /\.png$/, type: "asset/inline" },
        ] },
        optimization: { minimize: false },
        performance: false,
    });
    await new Promise((ok, fail) => compiler.run((err, stats) => {
        compiler.close(() => {
            if (err) return fail(err);
            if (stats.hasErrors()) return fail(new Error(stats.toString({ all: false, errors: true })));
            ok();
        });
    }));
    const bundle = await read(join(temp, "phone.js"));
    if (/NEXT_PUBLIC_API_URL|localhost:5000|\/auth\/csrf|navigator\.sendBeacon/.test(bundle)) {
        throw new Error("Live API code is forbidden in the practice bundle");
    }
    const compressed = await minify(bundle, { format: { comments: false, inline_script: true } });
    const js = compressed.code;
    if (!js || /<\/script/i.test(js)) throw new Error("Inline script validation failed");
    const digest = createHash("sha256").update(js).digest("base64");
    const cssPath = join(root, "app/globals.css");
    const { css } = await postcss([tailwindcss(join(root, "tailwind.config.js")), autoprefixer])
        .process(await read(cssPath) + "\n" + await read(join(here, "phone.css")), { from: cssPath });
    const licenses = await Promise.all(["react","react-dom","scheduler","tailwindcss"].map(async pkg =>
        pkg + "\n" + await read(join(root, "node_modules", pkg, "LICENSE"))));
    const html = [
        '<!doctype html><html lang="en"><head><meta charset="utf-8">',
        '<meta name="viewport" content="width=device-width, initial-scale=1">',
        '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'sha256-' +
            digest + '\'; style-src \'unsafe-inline\'; img-src data:; connect-src \'none\'; base-uri \'none\'; form-action \'none\'">',
        '<title>D.L.S. · Phone rehearsal</title><style>' + css + '</style></head>',
        '<body class="dls-site"><div id="phone"><p style="padding:24px">Open this downloaded file in a browser that runs JavaScript to start the offline rehearsal.</p></div>',
        '<script>' + js + '</script>',
        '<!--\n' + licenses.join("\n").replaceAll("--", "—") + '\n--></body></html>',
    ].join("\n");
    await writeFile(file, html);
    console.log("Offline components bundled in", Buffer.byteLength(html), "bytes");
} finally {
    await rm(temp, { recursive: true, force: true });
}
