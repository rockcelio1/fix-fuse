import {
  assertEquals,
  assertThrows,
  assertStringIncludes,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import { assertValidOtp, buildEmailPayload, isStrongAdminPassword } from "./index.ts";

Deno.test("assertValidOtp accepts 6-digit numeric code", () => {
  assertValidOtp("123456");
});

Deno.test("assertValidOtp rejects empty string", () => {
  assertThrows(() => assertValidOtp(""), Error, "vazio");
});

Deno.test("assertValidOtp rejects undefined / null", () => {
  assertThrows(() => assertValidOtp(undefined as unknown as string), Error);
  assertThrows(() => assertValidOtp(null as unknown as string), Error);
});

Deno.test("assertValidOtp rejects non-numeric content", () => {
  assertThrows(() => assertValidOtp("abc123"), Error);
  assertThrows(() => assertValidOtp("12 34"), Error);
});

Deno.test("buildEmailPayload (signup) fills subject and code", () => {
  const payload = buildEmailPayload({
    to: "user@example.com",
    type: "confirmacao_cadastro",
    name: "Maria",
    code: "123456",
  });
  assertEquals(payload.to, "user@example.com");
  assertEquals(payload.code, "123456");
  assertEquals(payload.type, "confirmacao_cadastro");
  assertStringIncludes(payload.subject, "Código de confirmação");
  assertEquals(payload.name, "Maria");
});

Deno.test("buildEmailPayload (resend) is identical to signup confirmation flow", () => {
  // resend reuses the same sendEmail/confirmacao_cadastro path
  const payload = buildEmailPayload({
    to: "user@example.com",
    type: "confirmacao_cadastro",
    name: null,
    code: "654321",
  });
  assertEquals(payload.code, "654321");
  assertEquals(payload.name, "usuário");
  assertStringIncludes(payload.subject, "FACOM");
});

Deno.test("buildEmailPayload (forgot-password) fills subject and code", () => {
  const payload = buildEmailPayload({
    to: "user@example.com",
    type: "recuperacao_senha",
    name: "João",
    code: "987654",
    related_user_id: "uuid-1",
  });
  assertEquals(payload.code, "987654");
  assertEquals(payload.type, "recuperacao_senha");
  assertStringIncludes(payload.subject, "Recuperação de senha");
  assertEquals((payload as any).related_user_id, "uuid-1");
});

Deno.test("buildEmailPayload throws when code is empty (signup)", () => {
  assertThrows(
    () =>
      buildEmailPayload({
        to: "u@e.com",
        type: "confirmacao_cadastro",
        code: "",
      }),
    Error,
    "vazio",
  );
});

Deno.test("buildEmailPayload throws when code is empty (forgot-password)", () => {
  assertThrows(
    () =>
      buildEmailPayload({
        to: "u@e.com",
        type: "recuperacao_senha",
        code: "   ",
      }),
    Error,
  );
});

Deno.test("buildEmailPayload subject is never empty for any supported type", () => {
  for (const type of ["confirmacao_cadastro", "recuperacao_senha"] as const) {
    const p = buildEmailPayload({ to: "u@e.com", type, code: "111111" });
    if (!p.subject || !p.subject.trim()) {
      throw new Error(`Subject vazio para tipo ${type}`);
    }
  }
});

Deno.test("isStrongAdminPassword rejects common weak admin reset passwords", () => {
  assertEquals(isStrongAdminPassword("123456"), false);
  assertEquals(isStrongAdminPassword("password"), false);
  assertEquals(isStrongAdminPassword("Senha123"), false);
  assertEquals(isStrongAdminPassword("Senha@123"), true);
});
