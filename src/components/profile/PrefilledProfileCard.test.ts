import { describe, it, expect } from "vitest";
import {
  validateRequesterFields,
  normalizeRequesterPhone,
} from "./PrefilledProfileCard";

describe("normalizeRequesterPhone", () => {
  it("formats raw digits into (DD) xxxxx-xxxx", () => {
    expect(normalizeRequesterPhone("27", "999220732")).toBe("(27) 99922-0732");
  });

  it("strips non-digits from input", () => {
    expect(normalizeRequesterPhone("(27)", "99922-0732")).toBe("(27) 99922-0732");
  });

  it("returns null when phone is empty", () => {
    expect(normalizeRequesterPhone("27", "")).toBeNull();
    expect(normalizeRequesterPhone("", "")).toBeNull();
  });
});

describe("validateRequesterFields - phone (DDD + número)", () => {
  const base = { full_name: "Maria Silva", ddd: "27", phone: "", patrimony: "" };

  it("accepts empty phone (campo opcional)", () => {
    expect(validateRequesterFields(base)).toEqual({});
  });

  it("accepts valid Brazilian mobile (DDD válido + 9 dígitos começando com 9)", () => {
    expect(
      validateRequesterFields({ ...base, ddd: "27", phone: "999220732" }),
    ).toEqual({});
  });

  it("rejects invalid DDD", () => {
    const errs = validateRequesterFields({ ...base, ddd: "20", phone: "999220732" });
    expect(errs.ddd).toBeDefined();
  });

  it("rejects phone with fewer than 9 digits", () => {
    const errs = validateRequesterFields({ ...base, ddd: "27", phone: "99922073" });
    expect(errs.phone).toMatch(/9 dígitos/);
  });

  it("rejects phone with more than 9 digits", () => {
    const errs = validateRequesterFields({ ...base, ddd: "27", phone: "9999999999" });
    expect(errs.phone).toBeDefined();
  });

  it("rejects mobile that does not start with 9", () => {
    const errs = validateRequesterFields({ ...base, ddd: "27", phone: "899220732" });
    expect(errs.phone).toMatch(/começar com 9/);
  });

  it("accepts all valid Brazilian DDDs", () => {
    const validDDDs = ["11", "21", "27", "31", "41", "51", "61", "71", "81", "91"];
    for (const ddd of validDDDs) {
      expect(
        validateRequesterFields({ ...base, ddd, phone: "987654321" }),
      ).toEqual({});
    }
  });
});

describe("validateRequesterFields - nome", () => {
  it("rejects nome com apenas uma palavra", () => {
    const errs = validateRequesterFields({
      full_name: "Maria",
      ddd: "27",
      phone: "",
      patrimony: "",
    });
    expect(errs.full_name).toMatch(/nome e sobrenome/);
  });

  it("accepts nome completo", () => {
    expect(
      validateRequesterFields({
        full_name: "Maria Silva",
        ddd: "27",
        phone: "",
        patrimony: "",
      }),
    ).toEqual({});
  });
});

describe("validateRequesterFields - patrimônio", () => {
  it("rejects patrimônio com menos de 6 dígitos", () => {
    const errs = validateRequesterFields({
      full_name: "",
      ddd: "27",
      phone: "",
      patrimony: "12345",
    });
    expect(errs.patrimony).toBeDefined();
  });

  it("accepts patrimônio com exatamente 6 dígitos", () => {
    expect(
      validateRequesterFields({
        full_name: "",
        ddd: "27",
        phone: "",
        patrimony: "001234",
      }),
    ).toEqual({});
  });
});
