import { cpSync, existsSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { transformSync } from "@babel/core";
import jsx from "@babel/plugin-transform-react-jsx";
import { execFileSync } from "node:child_process";

const [edition, source] = process.argv.slice(2);
if (!["personal", "beta"].includes(edition) || !source) {
  throw new Error("Usage: node prepare.mjs personal PERSONAL_SNAPSHOT | beta BETA_SNAPSHOT");
}

const appId = `jp.takkeelab.healthlog.${edition}preview`;
const appName = edition === "personal" ? "トレーニング 個人検証" : "トレーニング β検証";
const output = mkdtempSync(resolve("web-build-"));
function uniqueReplace(value, needle, replacement) {
  if ((needle instanceof RegExp ? [...value.matchAll(new RegExp(needle.source, "g"))].length : value.split(needle).length - 1) !== 1) throw new Error(`Unexpected source structure: ${String(needle).slice(0, 100)}`);
  return value.replace(needle, replacement);
}

try {
  const assets = ["index.html", "icon.png", "trainer-male.png", "trainer-female.png"];
  if (edition === "beta") assets.push("app.js", "styles.css", "react.production.min.js", "react-dom.production.min.js", "licenses");
  for (const file of assets) {
    cpSync(resolve(source, file), resolve(output, file), { recursive: true });
  }
  let html = readFileSync(resolve(output, "index.html"), "utf8");
  let app;
  if (edition === "personal") {
    if (existsSync(resolve(output, "app.js"))) throw new Error("Expected standalone personal web snapshot");
    const embedded = /<script type="text\/babel">([\s\S]+?)<\/script>/;
    app = html.match(embedded)?.[1];
    if (!app) throw new Error("Personal app script missing");
    app = uniqueReplace(app, /const GAS_WEBAPP_URL\s*=\s*"[^"]+";/, 'const GAS_WEBAPP_URL = "";');
    app = uniqueReplace(app, "const loadLogsFromGAS = () => {", "const loadLogsFromGAS = () => {\n        if (!GAS_WEBAPP_URL) return Promise.resolve();");
    const writes = /await fetch\(\s*GAS_WEBAPP_URL,\s*\{/g;
    if ([...app.matchAll(writes)].length !== 3) throw new Error("Unexpected personal sync structure");
    app = app.replace(writes, "if (GAS_WEBAPP_URL) await fetch(GAS_WEBAPP_URL, {");
    app = uniqueReplace(app, /\{tab === "home" && \(\s*<div className="space-y-4">/, '$&\n                <window.StepsCard cardClass={cardClass} />');
    app = uniqueReplace(app, /<button\s+type="button"\s+onClick=\{async \(\) => \{\s*setIsSending\(true\);\s*try \{\s*await loadLogsFromGAS\(\);[\s\S]+?"Sync Sheet"\}\s*<\/button>/, '<span aria-hidden="true" />');
    app = app.replace("この記録をGoogleスプレッドシートからも削除しますか？", "検証アプリ内のこの記録を削除しますか？");
    html = uniqueReplace(html, embedded, '<script src="steps.js"></script>\n  <script src="app.js"></script>');
    html = html.replace(/<script src="https:\/\/(unpkg\.com|cdn\.tailwindcss\.com)[^"]*"><\/script>/g, "");
    html = uniqueReplace(html, "</head>", '<script src="react.production.min.js"></script><script src="react-dom.production.min.js"></script>\n<link rel="stylesheet" href="styles.css">\n</head>');
    for (const dependency of ["react", "react-dom"]) {
      cpSync(resolve("node_modules", dependency, "umd", dependency + ".production.min.js"), resolve(output, dependency + ".production.min.js"));
      cpSync(resolve("node_modules", dependency, "LICENSE"), resolve(output, dependency + ".LICENSE.txt"));
    }
    cpSync("node_modules/tailwindcss/LICENSE", resolve(output, "tailwindcss.LICENSE.txt"));
    execFileSync(process.execPath, ["node_modules/tailwindcss/lib/cli.js", "--content", resolve(source, "index.html") + "," + resolve("steps.js"), "-o", resolve(output, "styles.css"), "--minify"], { stdio: "inherit" });
    app = transformSync(app, { babelrc: false, configFile: false, plugins: [[jsx, { runtime: "classic" }]] }).code;
  } else {
    app = readFileSync(resolve(output, "app.js"), "utf8");
    app = uniqueReplace(app, /\[tab === "home" && \(0, _jsxRuntime\.jsxs\)\("div", \{\s*className: "space-y-4",\s*children: \[/, '$&(0, _jsxRuntime.jsx)(window.StepsCard, { cardClass }), ');
    html = uniqueReplace(html, '<script src="app.js"></script>', '<script src="steps.js"></script>\n  <script src="app.js"></script>');
  }

  if (app.includes("script.google.com/macros")) throw new Error("Apps Script endpoint detected in validation build");
  writeFileSync(resolve(output, "index.html"), html.replace(/<title>.*?<\/title>/, `<title>${appName}</title>`));
  writeFileSync(resolve(output, "app.js"), app);
  cpSync("steps.js", resolve(output, "steps.js"));
  rmSync("www", { recursive: true, force: true });
  renameSync(output, "www");
  writeFileSync("capacitor.config.json", JSON.stringify({ appId, appName, webDir: "www" }, null, 2) + "\n");
} finally {
  rmSync(output, { recursive: true, force: true });
}
