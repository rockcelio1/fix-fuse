import { describe, it, expect } from "vitest";
import { normalizePhoneDigits } from "../new";

describe("normalizePhoneDigits", () => {
  it("remove parênteses, espaços e hífens", () => {
    expect(normalizePhoneDigits("(27)", "99922-0732")).toBe("27999220732");
  });

  it("aceita DDD e número já normalizados", () => {
    expect(normalizePhoneDigits("27", "999220732")).toBe("27999220732");
  });

  it("trata valores nulos/indefinidos", () => {
    expect(normalizePhoneDigits(null, undefined)).toBe("");
    expect(normalizePhoneDigits("", "")).toBe("");
  });

  it("remove letras e caracteres especiais", () => {
    expect(normalizePhoneDigits(" 27 ", "9.9922-0732abc")).toBe("27999220732");
  });

  it("preserva todos os dígitos quando há mais de 11", () => {
    expect(normalizePhoneDigits("27", "999220732 0")).toBe("279992207320");
  });
});
