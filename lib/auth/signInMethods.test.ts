import assert from "node:assert/strict";
import test from "node:test";
import { signedInWith } from "./signInMethods";

test("names every way to sign in once", () => {
  assert.equal(signedInWith(undefined), "Signed in");
  assert.equal(signedInWith([]), "Signed in");
  assert.equal(signedInWith(["google"]), "Signed in with Google");
  assert.equal(signedInWith(["email", "email-otp"]), "Signed in with email");
  assert.equal(signedInWith(["apple", "google", "email"]), "Signed in with Apple, Google and email");
});
