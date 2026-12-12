import assert from "node:assert/strict";
import { test } from "node:test";
import { cleanBarcodeNumber } from "./barcodeNumber";

void test("a typed barcode is checked by length and check digit (ISS-034)", () => {
  // Amul butter (EAN-13, India's 890 prefix), an EAN-8 and a UPC-A.
  assert.equal(cleanBarcodeNumber("8901262010016"), "8901262010016");
  assert.equal(cleanBarcodeNumber(" 8901 2620-10016 "), "8901262010016");
  assert.equal(cleanBarcodeNumber("96385074"), "96385074");
  assert.equal(cleanBarcodeNumber("036000291452"), "036000291452");
  // A typo in one digit, the wrong length, letters.
  assert.equal(cleanBarcodeNumber("8901262010017"), undefined);
  assert.equal(cleanBarcodeNumber("890126201001"), undefined);
  assert.equal(cleanBarcodeNumber("89012620100a6"), undefined);
  assert.equal(cleanBarcodeNumber(""), undefined);
});
