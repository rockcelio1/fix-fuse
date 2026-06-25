import { describe, it, expect } from "vitest";
import {
  ALLOWED_CLASSIFICATIONS,
  classifications,
  ratingToClassification,
} from "./TicketEvaluationForm";

describe("TicketEvaluationForm - classification mapping", () => {
  it("mantém os 5 valores permitidos sincronizados com o banco", () => {
    expect(ALLOWED_CLASSIFICATIONS).toEqual([
      "pessimo",
      "ruim",
      "regular",
      "bom",
      "otimo",
    ]);
  });

  it("mapeia 1..5 estrelas para valores válidos aceitos pelo CHECK constraint", () => {
    for (let rating = 1; rating <= 5; rating++) {
      const value = ratingToClassification(rating);
      expect(value).not.toBeNull();
      expect(ALLOWED_CLASSIFICATIONS).toContain(value!);
      expect(classifications[rating - 1].value).toBe(value);
    }
  });

  it("rejeita notas fora do intervalo 1..5", () => {
    expect(ratingToClassification(0)).toBeNull();
    expect(ratingToClassification(6)).toBeNull();
    expect(ratingToClassification(-1)).toBeNull();
    expect(ratingToClassification(2.5)).toBeNull();
    expect(ratingToClassification(NaN)).toBeNull();
  });

  it("cobre exatamente a regra 3 estrelas => regular (evita regressão)", () => {
    expect(ratingToClassification(3)).toBe("regular");
  });
});
