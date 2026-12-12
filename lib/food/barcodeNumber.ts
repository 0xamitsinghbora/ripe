/**
 * A barcode typed by hand (ISS-034): digits only, and the right length and
 * check digit for EAN-13, EAN-8 or UPC-A, so a typo is caught before the
 * lookup instead of coming back as "product not found".
 */
export function cleanBarcodeNumber(text: string): string | undefined {
  const digits = text.replace(/[\s-]/g, "");
  if (!/^\d+$/.test(digits) || ![8, 12, 13].includes(digits.length)) return undefined;
  // GS1 check digit: from the right (check digit excluded), weights 3, 1, 3, ...
  const body = digits.slice(0, -1);
  let sum = 0;
  for (let i = 0; i < body.length; i++) {
    const digit = Number(body[body.length - 1 - i]);
    sum += digit * (i % 2 === 0 ? 3 : 1);
  }
  const check = (10 - (sum % 10)) % 10;
  return check === Number(digits.at(-1)) ? digits : undefined;
}
