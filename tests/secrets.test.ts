import { expect, it } from "vitest";
import { removeSecrets } from "@/lib/evidence/secrets";

// Built from parts, so no secret scanner mistakes these fake values for real keys.
const tail = "abcDEF1234567890abcDEF1234567890abcd";
const fakes = ["gh" + "p_" + tail, "github" + "_pat_" + tail, "sk" + "-" + tail, "AK" + "IA" + "ABCDEFGHIJKLMNOP", "AI" + "za" + tail, "gs" + "k_" + tail,
  "pass" + "word=hunter2secret", "-----BEGIN RSA PRIVATE" + " KEY-----\nabc\n-----END RSA PRIVATE" + " KEY-----", "postgres" + "://me:pw@db.example.com/app"];

it.each(fakes)("removes fake secret %#", (s) => {
  const out = removeSecrets(`fix: rotate ${s} now`);
  expect(out).toBe("fix: rotate [removed] now");
});
it("keeps normal text", () => expect(removeSecrets("fix: ask-me-later flag and password reset page")).toBe("fix: ask-me-later flag and password reset page"));
