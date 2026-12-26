import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFileSync } from "node:fs";

const source = readFileSync(new URL("../overlay/browser/components/cuqui/CuquiSearch.sys.mjs", import.meta.url), "utf8");
function fixture() {
  const opened = [];
  const helpers = source.slice(source.indexOf("function rankActions"), source.indexOf("async function webResults"));
  const commands = source.slice(source.indexOf("  const command ="), source.indexOf("  function select("));
  const context = {
    URL, openSettings: fragment => opened.push(fragment),
    win: { openTrustedLinkIn: url => opened.push(url) },
    ChromeUtils: { importESModule: () => ({ MigrationUtils: {
      showMigrationWizard: () => opened.push("import"), MIGRATION_ENTRYPOINTS: { PREFERENCES: "preferences" },
    } }) },
  };
  return { opened, ...vm.runInNewContext(helpers + commands +
    "\n({ rank: q => rankActions(actions, q), resultURL, extractResults })", context) };
}

test("Cuqui actions resolve to their destinations", () => {
  const { rank, opened } = fixture();
  for (const [q, destination] of Object.entries({
    themes: "#appearance", mouse: "#cursors", "cuqui cursor settings": "#cursors",
    "quick search": "#quick-search", "spotlight": "#quick-search",
    "import browser": "import", passwords: "about:logins", "saved passwords": "about:logins",
    "sleep tabs": "#performance", "keyboard sounds": "#sounds", updates: "#updates",
    unlockify: "#tweaks", snapchat: "#tweaks", "spotify ad block": "#tweaks",
  })) {
    rank(q)[0].run();
    assert.equal(opened.at(-1), destination, q);
  }
  assert.equal(rank("isle").length, 0);
  assert.equal(rank("a").length, 0);
});

test("Quick Search AI routing, synced search extraction, and inline ghost completion", () => {
  const qsHelpers = source.slice(
    source.indexOf("const ALL_SOURCES ="),
    source.indexOf("function websiteURL(")
  );
  const ghostHelper = source.slice(
    source.indexOf("function computeGhostSuffix("),
    source.indexOf("function createSearch(")
  );
  const { resolveAiDestination, shouldShowAi, extractQueryFromSearchURL, computeGhostSuffix } =
    vm.runInNewContext(
      qsHelpers + ghostHelper + "\n({ resolveAiDestination, shouldShowAi, extractQueryFromSearchURL, computeGhostSuffix })",
      { URL }
    );

  // AI providers + strict https custom URL validation
  assert.equal(
    resolveAiDestination("rust glass", { aiProvider: "perplexity", aiCustomUrl: "" }).url,
    "https://www.perplexity.ai/search?q=rust%20glass"
  );
  assert.equal(
    resolveAiDestination("hello world", { aiProvider: "custom", aiCustomUrl: "https://ai.example.org/ask?prompt={query}" }).url,
    "https://ai.example.org/ask?prompt=hello%20world"
  );
  // Reject non-HTTPS custom AI URLs cleanly by falling back to ChatGPT
  assert.ok(
    resolveAiDestination("hello", { aiProvider: "custom", aiCustomUrl: "javascript:alert(1)" }).url.startsWith("https://chatgpt.com/")
  );

  // AI trigger rules
  const baseCfg = { enabledSources: { ai: true, websites: true }, sourceOrder: ["websites", "ai"], aiTrigger: "questions" };
  assert.equal(shouldShowAi("how do lenses refract light", baseCfg, "all"), true);
  assert.equal(shouldShowAi("github", baseCfg, "all"), false);
  assert.equal(shouldShowAi("github", baseCfg, "ai"), true);

  // Search URL extraction for recent-search sync
  assert.equal(extractQueryFromSearchURL("https://www.google.com/search?q=cuqui+browser&udm=14"), "cuqui browser");
  assert.equal(extractQueryFromSearchURL("https://duckduckgo.com/?q=liquid+glass"), "liquid glass");
  assert.equal(extractQueryFromSearchURL("https://example.org/page"), null);

  // Inline ghost completion
  assert.equal(
    computeGhostSuffix("git", [{ host: "github.com", label: "GitHub" }]),
    "hub.com"
  );
  assert.equal(
    computeGhostSuffix("how to ", [{ completion: "how to make glass" }]),
    "make glass"
  );
});

test("links accept direct web URLs and Google redirects only", () => {
  const { resultURL } = fixture();
  assert.equal(resultURL("/url?q=https%3A%2F%2Fexample.org%2Fdocs").href, "https://example.org/docs");
  assert.equal(resultURL("https://example.org/").hostname, "example.org");
  for (const raw of ["javascript:alert(1)", "chrome://browser", "file:///local", "/search?q=x",
    "https://name:secret@example.org", "/url?q=about:config", "/url?q=data:text/html,bad"]) {
    assert.equal(resultURL(raw), null);
  }
});

test("titles and domains are extracted once, remote and SVG icons are ignored", () => {
  const { extractResults } = fixture();
  const heading = (href, icon) => ({ textContent: "  Example   site  ", closest: () => ({
    getAttribute: () => href, querySelector: () => ({ getAttribute: () => icon }),
  }) });
  const rows = extractResults({ querySelectorAll: () => [
    heading("https://www.example.org/", "data:image/png;base64,AAAA"),
    heading("https://www.example.org/", ""), heading("https://example.com/", "https://other.example/icon"),
    heading("https://example.net/", "data:image/svg+xml;base64,AAAA"), heading("javascript:alert(1)", ""),
  ] });
  assert.equal(rows.length, 3);
  assert.equal(rows[0].label, "Example site");
  assert.equal(rows[0].host, "example.org");
  assert.equal(rows[0].icon, "data:image/png;base64,AAAA");
  assert.equal(rows[1].icon, null);
  assert.equal(rows[2].icon, null);
});
