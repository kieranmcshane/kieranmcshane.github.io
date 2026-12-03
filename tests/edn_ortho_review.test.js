const assert = require("node:assert/strict");
const { createHash, webcrypto } = require("node:crypto");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const test = require("node:test");
const { createContext, runInContext } = require("node:vm");

const source = join(__dirname, "..", "edn-ortho");
const catalog = readFileSync(join(source, "cartes.json"), "utf8");
const script = readFileSync(join(source, "relecture.js"), "utf8").replace(/\nstart\(\);\s*$/, "");
const releases = JSON.parse(readFileSync(join(source, "review-releases.json"), "utf8"));
const revisionOf = (text) => createHash("sha256").update(text).digest("hex").slice(0, 16);
const current = revisionOf(catalog);
const key = (revision, id) => `edn-ortho-feedback:${revision}:${id}`;
const saved = (choice, comment = "") => JSON.stringify({ choice, comment });

function reviewPage({ ledger = releases, storage = new Map(), cards }) {
  const elements = new Map();
  const requests = [];
  const getElementById = (id) => {
    if (!elements.has(id)) elements.set(id, { hidden: true, addEventListener() {} });
    return elements.get(id);
  };
  const context = createContext({
    document: { getElementById },
    window: { addEventListener() {} },
    crypto: webcrypto,
    TextEncoder,
    fetch: async (url, options) => {
      requests.push([url, options.cache]);
      return { ok: true, json: async () => ledger };
    },
    localStorage: {
      getItem: (id) => storage.get(id) ?? null,
      setItem: (id, value) => storage.set(id, value),
      removeItem: (id) => storage.delete(id),
    },
    cards: cards.map((id) => ({ id })),
  });
  const run = (expression) => runInContext(expression, context);
  run(script);
  run("allCards = cards; matching = cards;");
  return {
    load(data) {
      context.data = data;
      return run("loadReviews(data)");
    },
    record(id) {
      context.cardId = id;
      return JSON.parse(run("JSON.stringify(reviews.get(cardId) ?? null)"));
    },
    change(id, choice) {
      context.cardId = id;
      getElementById("review-choice").value = choice;
      getElementById("review-comment").value = "";
      run("position = matching.findIndex((card) => card.id === cardId); saveReview();");
    },
    requests,
    elements,
  };
}

test("the published catalog has a review release containing only actual card IDs", () => {
  const knownIds = new Set(JSON.parse(catalog).flatMap(({ cards }) => cards.map(({ id }) => id)));
  assert.equal(releases.at(-1).revision, current);
  assert.equal(new Set(releases.map(({ revision }) => revision)).size, releases.length);
  for (const { changedCards } of releases) {
    for (const id of changedCards) assert(knownIds.has(id), id);
  }
});

test("a cached script reads the release for the catalog it loaded", async () => {
  const newer = JSON.stringify([{ item: "365", cards: [{ id: "365-12" }, { id: "365-52" }] }]);
  const revision = revisionOf(newer);
  const locale = new Map([
    [key(releases[0].revision, "365-12"), saved("valid")],
    [key(current, "365-52"), saved("edit", "À préciser")],
  ]);
  const ledger = [...releases, { revision, changedCards: ["365-52"] }];
  const page = reviewPage({ ledger, storage: locale, cards: ["365-12", "365-52"] });
  await page.load(newer);
  assert.deepEqual(page.requests, [[`review-releases.json?cards=${revision}`, "no-cache"]]);
  assert.deepEqual(page.record("365-12"), { choice: "valid", comment: "" });
  assert.equal(page.record("365-52"), null);
});

test("a review filed under a later release remains visible and can be cleared", async () => {
  const misplaced = key(current, "365-12");
  const canonical = key(releases[0].revision, "365-12");
  const locale = new Map([[misplaced, saved("edit", "Légende")]]);
  const page = reviewPage({ storage: locale, cards: ["365-12"] });
  await page.load(catalog);
  assert.deepEqual(page.record("365-12"), { choice: "edit", comment: "Légende" });
  assert.equal(locale.has(canonical), false);
  page.change("365-12", "valid");
  assert.equal(locale.get(canonical), saved("valid"));
  assert.equal(locale.has(misplaced), false);
  page.change("365-12", "");
  assert.equal(locale.size, 0);
  const reloaded = reviewPage({ storage: locale, cards: ["365-12"] });
  await reloaded.load(catalog);
  assert.equal(reloaded.record("365-12"), null);
});

test("a missing review release leaves stored reviews untouched", async () => {
  const existing = key(releases[0].revision, "365-12");
  const locale = new Map([[existing, saved("valid")]]);
  const page = reviewPage({ ledger: releases.slice(0, -1), storage: locale, cards: ["365-12"] });
  await page.load(catalog);
  page.change("365-12", "edit");
  assert.equal(page.elements.get("review-version-error").hidden, false);
  assert.deepEqual([...locale], [[existing, saved("valid")]]);
});
