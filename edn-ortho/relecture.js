"use strict";

const byId = (id) => document.getElementById(id);
const itemSelect = byId("item");
const rankSelect = byId("rank");
const query = byId("query");
const status = byId("status");
const study = byId("study");
const reveal = byId("reveal");
const answer = byId("answer");
const questions = byId("questions");
const index = byId("index");
const photo = byId("radiograph");
const previous = byId("previous");
const next = byId("next");
const reviewChoice = byId("review-choice");
const reviewComment = byId("review-comment");
const reviewMessage = byId("review-message");
const reviewCopy = byId("review-copy");
const reviews = new Map();
const studyFigures = byId("study-figures");
const answerIllustrations = byId("answer-illustrations");
const answerFigures = byId("answer-figures");
let reviewRevision;
let reviewReleases = [];
const reviewReleaseByCard = new Map();
let allCards = [];
let matching = [];
let position = 0;
let linkedItems = [];

const relatedCards = {
  "156-040": [
    "156-039"
  ],
  "200-023": [
    "156-049"
  ],
  "334-C087": [
    "093-038",
    "093-039"
  ],
  "362-042": [
    "362-010"
  ],
  "364-055": [
    "364-054"
  ],
  "365-16": [
    "365-15"
  ],
  "365-31": [
    "365-18",
    "199-010",
    "199-017"
  ],
  "365-40": [
    "365-41"
  ],
  "365-49": [
    "365-29",
    "365-30"
  ]
};

const searchable = (text) => text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
const fragment = (card) => "#" + encodeURIComponent(card.id);

function setAnswer(shown) {
  answer.hidden = !shown || !answer.childElementCount;
  reveal.setAttribute("aria-expanded", String(shown));
  reveal.textContent = shown ? "Masquer la réponse" : "Afficher la réponse";
  byId("mask").hidden = shown;
  byId("caption-answer").hidden = !shown;
  answerIllustrations.open = shown && !answerIllustrations.hidden;
}

function sourceLink(source) {
  const li = document.createElement("li");
  const link = document.createElement("a");
  link.href = source.url;
  link.textContent = source.label;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  li.append(link);
  return li;
}

function reviewKeys(card) {
  const first = reviewReleaseByCard.get(card.id) ?? 0;
  // Cached scripts sometimes filed an unchanged card under the current release.
  const revisions = [reviewReleases[first], ...reviewReleases.slice(first + 1).reverse()];
  return revisions.map(({ revision }) => `edn-ortho-feedback:${revision}:${card.id}`);
}

function showReview(card) {
  byId("card-review").hidden = !reviewRevision;
  const record = reviews.get(card.id);
  reviewChoice.value = record?.choice ?? "";
  reviewComment.value = record?.comment ?? "";
  byId("review-comment-field").hidden = reviewChoice.value !== "edit";
}

function renderIllustration(illustration) {
  const figure = byId("figure-template").content.firstElementChild.cloneNode(true);
  const link = figure.querySelector(".open-study-figure");
  link.href = illustration.file;
  const picture = link.firstElementChild;
  picture.alt = illustration.alt;
  picture.src = illustration.file;
  figure.querySelector(".study-figure-label").textContent = illustration.label;
  const source = figure.querySelector(".study-figure-source");
  source.href = illustration.source;
  source.textContent = illustration.credit;
  if (illustration.license) {
    const license = figure.querySelector(".study-figure-license");
    license.hidden = false;
    license.href = illustration.license.url;
    license.textContent = illustration.license.label;
  }
  return figure;
}

function showFigureIndex() {
  const illustrated = allCards.filter((card) => card.illustration || card.image || card.figure);
  byId("figure-links").replaceChildren(...illustrated.map((card) => {
    const li = document.createElement("li");
    const link = document.createElement("a");
    link.href = fragment(card);
    const title = card.illustration?.title ?? (card.image ? "Radiographie du rachis" : "Figure du Collège");
    link.textContent = `${card.id} · ${title}`;
    li.append(link);
    return li;
  }));
  byId("figure-index").hidden = !illustrated.length;
}

function showReviewSummary() {
  const valid = [];
  const edits = [];
  for (const card of allCards) {
    const record = reviews.get(card.id);
    if (record?.choice === "valid") valid.push(card.id);
    if (record?.choice === "edit") {
      const comment = record.comment.trim().replace(/\s+/g, " ");
      edits.push(comment ? `${card.id} – ${comment}` : card.id);
    }
  }
  const hasReviews = valid.length + edits.length > 0;
  byId("review-count").textContent = hasReviews ? `(${valid.length + edits.length})` : "";
  byId("review-message-field").hidden = !hasReviews;
  reviewCopy.disabled = !hasReviews;
  byId("review-copy-status").textContent = "";
  reviewMessage.value = hasReviews ? [
    `Relecture orthopédie EDN 2027 · version ${reviewRevision}`,
    valid.length ? `Validées\n${valid.join(", ")}` : "",
    edits.length ? `À corriger\n${edits.join("\n")}` : "",
  ].filter(Boolean).join("\n\n") : "";
}

function saveReview() {
  const card = matching[position];
  if (!card || !reviewRevision) return;
  const choice = reviewChoice.value;
  const record = { choice, comment: choice === "edit" ? reviewComment.value : "" };
  if (choice) reviews.set(card.id, record);
  else reviews.delete(card.id);
  byId("review-comment-field").hidden = choice !== "edit";
  if (choice !== "edit") reviewComment.value = "";
  try {
    const [key, ...otherKeys] = reviewKeys(card);
    if (choice) localStorage.setItem(key, JSON.stringify(record));
    for (const otherKey of otherKeys) localStorage.removeItem(otherKey);
    if (!choice) localStorage.removeItem(key);
  } catch {
    byId("review-storage-error").hidden = false;
  }
  showReviewSummary();
}

function loadSavedReview(card) {
  for (const key of reviewKeys(card)) {
    const saved = localStorage.getItem(key);
    if (!saved) continue;
    try {
      const record = JSON.parse(saved);
      if (record && ["valid", "edit"].includes(record.choice) && typeof record.comment === "string") return record;
    } catch {
      // Ignore a malformed entry so remaining cards and review versions can still load.
    }
  }
}

async function loadReviews(data) {
  if (!crypto.subtle) return;
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(data));
  const revision = Array.from(new Uint8Array(hash).slice(0, 8), (byte) => byte.toString(16).padStart(2, "0")).join("");
  try {
    const response = await fetch(`review-releases.json?cards=${revision}`, { cache: "no-cache" });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const releases = await response.json();
    const releaseIndex = releases.findIndex((release) => release.revision === revision);
    if (releaseIndex < 0) throw new Error("Review version unavailable");
    // Only the cards listed as changed start with an empty review for that release.
    reviewReleases = releases.slice(0, releaseIndex + 1);
    for (const [index, release] of reviewReleases.entries()) {
      for (const id of release.changedCards) reviewReleaseByCard.set(id, index);
    }
    reviewRevision = revision;
  } catch {
    byId("review-version-error").hidden = false;
    return;
  }
  try {
    for (const card of allCards) {
      const record = loadSavedReview(card);
      if (record) reviews.set(card.id, record);
    }
  } catch {
    byId("review-storage-error").hidden = false;
  }
  byId("review-summary").hidden = false;
  showReviewSummary();
}

function showCard({ updateUrl = false, focus = false } = {}) {
  const card = matching[position];
  study.hidden = !card;
  if (!card) {
    status.textContent = "Aucune carte ne correspond aux filtres.";
    if (updateUrl) history.replaceState(null, "", location.pathname + location.search);
    return;
  }
  status.textContent = `Carte ${position + 1} sur ${matching.length.toLocaleString("fr-FR")}`;
  byId("front").textContent = card.front;
  byId("item-title").textContent = `${card.item} · ${card.title}`;
  byId("card-rank").textContent = `Rang ${card.rank}`;
  const cardId = byId("card-id");
  cardId.textContent = card.id;
  cardId.href = fragment(card);
  const figure = byId("figure-source");
  const originalFigure = card.illustration?.reference ?? card.figure;
  figure.hidden = !originalFigure;
  if (originalFigure) {
    figure.firstElementChild.href = originalFigure;
    figure.firstElementChild.textContent = card.illustration?.referenceLabel ?? "Ouvrir la figure dans la source";
  }
  photo.hidden = !card.image;
  if (card.image) {
    photo.firstElementChild.src = card.image;
    byId("caption-answer").textContent = card.back[0];
  }
  const answerLines = card.image ? card.back.slice(1) : card.back;
  answer.replaceChildren(...answerLines.map((line) => {
    const paragraph = document.createElement("p");
    paragraph.textContent = line;
    return paragraph;
  }));
  const illustrations = [...(card.illustration?.examples ?? [])];
  if (card.illustration?.file) illustrations.push(card.illustration);
  const frontFigures = illustrations.filter((illustration) => illustration.side !== "back");
  const backFigures = illustrations.filter((illustration) => illustration.side === "back");
  studyFigures.replaceChildren(...frontFigures.map(renderIllustration));
  answerFigures.replaceChildren(...backFigures.map(renderIllustration));
  answerIllustrations.hidden = !backFigures.length;
  setAnswer(false);
  showReview(card);
  const related = (relatedCards[card.id] ?? []).map((id) => allCards.find((entry) => entry.id === id)).filter(Boolean);
  byId("related").hidden = !related.length;
  byId("related-list").replaceChildren(...related.map((entry) => {
    const li = document.createElement("li");
    const link = document.createElement("a");
    link.href = fragment(entry);
    link.textContent = `${entry.id} · ${entry.front}`;
    li.append(link);
    return li;
  }));
  byId("related").open = false;
  byId("source-list").replaceChildren(...card.sources.map(sourceLink));
  byId("sources").open = false;
  previous.disabled = position === 0;
  next.disabled = position + 1 >= matching.length;
  questions.querySelector("[aria-current]")?.removeAttribute("aria-current");
  questions.children[position]?.firstElementChild.setAttribute("aria-current", "true");
  if (updateUrl) history.replaceState(null, "", fragment(card));
  if (focus) byId("front").focus();
}

function showIndex() {
  questions.replaceChildren(...matching.map((card, i) => {
    const li = document.createElement("li");
    const link = document.createElement("a");
    link.href = fragment(card);
    link.textContent = `${card.id} · ${card.rank} · ${card.front}`;
    if (position === i) link.setAttribute("aria-current", "true");
    link.addEventListener("click", (event) => {
      event.preventDefault();
      position = i;
      showCard({ updateUrl: true, focus: true });
    });
    li.append(link);
    return li;
  }));
}

function applyFilters({ selected, updateUrl = false } = {}) {
  const items = itemSelect.value.split(",").filter(Boolean);
  const rank = rankSelect.value;
  const terms = searchable(query.value).trim().split(/\s+/).filter(Boolean);
  matching = allCards.filter((card) =>
    (!items.length || items.includes(card.item)) &&
    (!rank || card.rank === rank) &&
    terms.every((term) => card.searchText.includes(term))
  );
  position = Math.max(0, matching.findIndex((card) => card.id === selected));
  if (index.open && matching.length) showIndex();
  else questions.replaceChildren();
  showCard({ updateUrl });
}

function openFragment() {
  const card = allCards.find((entry) => fragment(entry) === location.hash);
  const useLinkedItems = linkedItems.length && (!card || linkedItems.includes(card.item));
  itemSelect.value = useLinkedItems ? linkedItems.join(",") : card?.item ?? "364";
  rankSelect.value = "";
  query.value = "";
  applyFilters({ selected: card?.id });
}

function move(step) {
  const destination = position + step;
  if (destination >= 0 && destination < matching.length) {
    position = destination;
    showCard({ updateUrl: true, focus: true });
  }
}

async function start() {
  try {
    const [response, illustrations] = await Promise.all([
      fetch("cartes.json", { cache: "no-cache" }),
      fetch("figures.json", { cache: "no-cache" })
        .then((response) => response.ok ? response.json() : {})
        .catch(() => ({})),
    ]);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.text();
    const items = JSON.parse(data);
    for (const { item, title, cards } of items) {
      itemSelect.add(new Option(`${item} · ${title} (${cards.length})`, item));
      for (const card of cards) {
        const searchText = searchable([card.id, title, card.front, ...card.back].join(" "));
        allCards.push({ ...card, item, title, searchText, illustration: illustrations[card.id] });
      }
    }
    const requestedItems = new URLSearchParams(location.search).get("items")?.split(",") ?? [];
    const itemCounts = new Map(items.map(({ item, cards }) => [item, cards.length]));
    if (requestedItems.length && requestedItems.every((item) => itemCounts.has(item))) {
      linkedItems = [...new Set(requestedItems)];
      if (linkedItems.length > 1) {
        const count = linkedItems.reduce((sum, item) => sum + itemCounts.get(item), 0);
        const label = new Intl.ListFormat("fr").format(linkedItems);
        itemSelect.add(new Option(`Items ${label} (${count})`, linkedItems.join(",")), 1);
      }
    }
    openFragment();
    showFigureIndex();
    await loadReviews(data);
    if (matching[position]) showReview(matching[position]);
  } catch (error) {
    status.textContent = "Le chargement des cartes a échoué. Recharge la page pour réessayer.";
    console.error(error);
  }
}

for (const field of [itemSelect, rankSelect, query]) {
  field.addEventListener("input", () => applyFilters({ updateUrl: true }));
}
index.addEventListener("toggle", () => {
  if (index.open) showIndex();
});
reveal.addEventListener("click", () => setAnswer(reveal.getAttribute("aria-expanded") !== "true"));
previous.addEventListener("click", () => move(-1));
next.addEventListener("click", () => move(1));
reviewChoice.addEventListener("change", saveReview);
reviewComment.addEventListener("input", saveReview);
reviewCopy.addEventListener("click", async () => {
  const feedback = byId("review-copy-status");
  try {
    await navigator.clipboard.writeText(reviewMessage.value);
    feedback.textContent = "Récapitulatif copié.";
  } catch {
    reviewMessage.focus();
    reviewMessage.select();
    feedback.textContent = "Le texte est sélectionné. Copie-le dans Messages.";
  }
});
window.addEventListener("hashchange", openFragment);
start();
