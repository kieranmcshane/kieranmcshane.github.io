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
let allCards = [];
let matching = [];
let position = 0;

const searchable = (text) => text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
const fragment = (card) => "#" + encodeURIComponent(card.id);

function setAnswer(shown) {
  answer.hidden = !shown || !answer.childElementCount;
  reveal.setAttribute("aria-expanded", String(shown));
  reveal.textContent = shown ? "Masquer la réponse" : "Afficher la réponse";
  byId("mask").hidden = shown;
  byId("caption-answer").hidden = !shown;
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
  figure.hidden = !card.figure;
  if (card.figure) figure.firstElementChild.href = card.figure;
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
  setAnswer(false);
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
  const item = itemSelect.value;
  const rank = rankSelect.value;
  const terms = searchable(query.value).trim().split(/\s+/).filter(Boolean);
  matching = allCards.filter((card) =>
    (!item || card.item === item) &&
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
  itemSelect.value = card?.item ?? "364";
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
    const response = await fetch("cartes.json");
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const items = await response.json();
    for (const { item, title, cards } of items) {
      itemSelect.add(new Option(`${item} · ${title} (${cards.length})`, item));
      for (const card of cards) {
        const searchText = searchable([card.id, title, card.front, ...card.back].join(" "));
        allCards.push({ ...card, item, title, searchText });
      }
    }
    openFragment();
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
window.addEventListener("hashchange", openFragment);
start();
