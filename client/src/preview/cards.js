import { CARDS } from "../../../shared/contracts/cards.js";

const viewer = document.getElementById("cardViewer");
const largeCard = document.getElementById("largeCard");
const title = document.getElementById("cardTitle");
const ability = document.getElementById("cardAbility");
let enlargedFrom;

function placeholder(role) {
  const face = document.createElement("span");
  face.className = "placeholder";
  const letter = document.createElement("span");
  letter.textContent = role ? role[0] : "?";
  const label = document.createElement("small");
  label.textContent = role ? "Art placeholder" : "Card back placeholder";
  face.append(letter, label);
  return face;
}

function artwork(role) {
  const file = CARDS[role]?.image;
  if (!file) return placeholder(role);
  const image = new Image();
  image.alt = role + " card by Abby";
  image.onerror = () => image.replaceWith(placeholder(role));
  image.src = "/images/" + file;
  return image;
}

function enlarge(button, role) {
  enlargedFrom = button;
  largeCard.dataset.face = role;
  largeCard.replaceChildren(artwork(role));
  title.textContent = role;
  ability.textContent = CARDS[role].hint;
  viewer.showModal();
}

viewer.onclose = () => {
  if (viewer.open) return;
  enlargedFrom = null;
  delete largeCard.dataset.face;
  largeCard.replaceChildren();
  title.textContent = ability.textContent = "";
};
viewer.onclick = event => {
  if (event.target === viewer) viewer.close();
};

// Never put the private role, even in a label or image URL, on a covered card.
export function setCard(button, role, covered = false) {
  const face = covered ? "back" : role;
  if ((button.dataset.face ?? null) === face) return;
  if (enlargedFrom === button) viewer.close();
  button.replaceChildren();
  button.onclick = null;
  button.removeAttribute("aria-label");
  delete button.dataset.face;
  if (!face) return;
  button.dataset.face = face;
  button.disabled = covered;
  button.append(artwork(covered ? null : role));
  button.setAttribute("aria-label", covered ? "Hidden card" : "Enlarge " + role + " card");
  if (!covered) button.onclick = () => enlarge(button, role);
}

export function showDeck() {
  const deck = document.getElementById("deck");
  if (deck.childElementCount) return;
  for (const role of Object.keys(CARDS)) {
    const item = document.createElement("figure");
    const button = document.createElement("button");
    button.className = "cardArt";
    button.setAttribute("aria-haspopup", "dialog");
    setCard(button, role);
    const name = document.createElement("figcaption");
    name.textContent = role;
    item.append(button, name);
    deck.append(item);
  }
}
