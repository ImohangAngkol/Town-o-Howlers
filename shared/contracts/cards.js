// Add an image filename only when Abby's finished card is ready for players.
// This is a public reference deck, independent of any player's private deal.
export const CARDS = {
  Villager: {
    image: "card_villager.png",
    hint: "Compare stories and vote out the wolf. You have no night action.",
  },
  Seer: { hint: "Inspect one player's role each night for 1 gold. Only you see the result." },
  Werewolf: {
    image: "card_werewolf.png",
    hint: "Hunt at night. Win when you match the village in numbers.",
  },
  Hunter: { hint: "When eliminated, spend 3 gold for one final shot or pass." },
  "Body Guard": { hint: "Protect one player each night. You may protect yourself." },
};
