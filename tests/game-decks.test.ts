import { describe, expect, it } from "vitest";
import { getTabuDeck, TABU_CARDS, TABU_CATEGORIES } from "../shared/game-decks";

describe("Tabu decks", () => {
  it("contains 150 unique words split evenly across five decks", () => {
    expect(TABU_CARDS).toHaveLength(150);
    expect(
      new Set(TABU_CARDS.map((card) => card.word.toLocaleLowerCase("tr-TR")))
        .size,
    ).toBe(150);

    for (const category of TABU_CATEGORIES) {
      expect(getTabuDeck(category)).toHaveLength(30);
    }
  });

  it("gives every word five distinct forbidden words", () => {
    for (const card of TABU_CARDS) {
      expect(card.forbidden).toHaveLength(5);
      const forbidden = card.forbidden.map((word) =>
        word.toLocaleLowerCase("tr-TR"),
      );
      expect(new Set(forbidden).size).toBe(5);
      expect(forbidden).not.toContain(card.word.toLocaleLowerCase("tr-TR"));
      expect(forbidden.every((word) => word.length > 0)).toBe(true);
    }
  });
});
