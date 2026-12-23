import {
  generateKeyPairSync,
  randomBytes,
  sign as cryptoSign,
  verify as cryptoVerify,
  X509Certificate,
} from "node:crypto";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

/**
 * Generates an RSA-2048 private key and a self-signed X.509 v3 code-signing
 * certificate (with `codeSigning` Extended Key Usage) using pure Node crypto —
 * no external `openssl` binary required.
 *
 * Usage:
 *   npm run ota:keygen
 *   npm run ota:keygen -- --force
 *   npm run ota:keygen -- --out-dir certs --cn "Ripe OTA Signing (local)"
 */

function derLen(length: number): Buffer {
  if (length < 0x80) return Buffer.from([length]);
  const bytes: number[] = [];
  let n = length;
  while (n > 0) {
    bytes.unshift(n & 0xff);
    n >>= 8;
  }
  return Buffer.from([0x80 | bytes.length, ...bytes]);
}

function derTlv(tag: number, content: Buffer): Buffer {
  return Buffer.concat([Buffer.from([tag]), derLen(content.length), content]);
}

const derSeq = (...items: Buffer[]) => derTlv(0x30, Buffer.concat(items));
const derSet = (...items: Buffer[]) => derTlv(0x31, Buffer.concat(items));
const derInt = (bytes: Buffer) => {
  const normalized = bytes[0] & 0x80 ? Buffer.concat([Buffer.from([0x00]), bytes]) : bytes;
  return derTlv(0x02, normalized);
};
const derBitStr = (bytes: Buffer, unusedBits = 0) =>
  derTlv(0x03, Buffer.concat([Buffer.from([unusedBits]), bytes]));
const derOctetStr = (bytes: Buffer) => derTlv(0x04, bytes);
const derNull = () => Buffer.from([0x05, 0x00]);
const derOid = (derBytes: number[]) => derTlv(0x06, Buffer.from(derBytes));
const derUtf8 = (text: string) => derTlv(0x0c, Buffer.from(text, "utf8"));
const derCtx = (index: number, content: Buffer) => derTlv(0xa0 + index, content);
const derBool = (value: boolean) => Buffer.from([0x01, 0x01, value ? 0xff : 0x00]);

function derGeneralizedTime(date: Date): Buffer {
  const pad = (n: number, len = 2) => String(n).padStart(len, "0");
  const str =
    `${pad(date.getUTCFullYear(), 4)}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}` +
    `${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}Z`;
  return derTlv(0x18, Buffer.from(str, "ascii"));
}

function toPem(label: string, der: Buffer): string {
  const b64 = der.toString("base64");
  const lines = b64.match(/.{1,64}/g) ?? [];
  return `-----BEGIN ${label}-----\n${lines.join("\n")}\n-----END ${label}-----\n`;
}

// ASN.1 DER OID bytes
const OID_SHA256_WITH_RSA = [0x2a, 0x86, 0x48, 0x86, 0xf7, 0x0d, 0x01, 0x01, 0x0b];
const OID_COMMON_NAME = [0x55, 0x04, 0x03];
const OID_KEY_USAGE = [0x55, 0x1d, 0x0f];
const OID_BASIC_CONSTRAINTS = [0x55, 0x1d, 0x13];
const OID_EXT_KEY_USAGE = [0x55, 0x1d, 0x25];
const OID_ID_KP_CODE_SIGNING = [0x2b, 0x06, 0x01, 0x05, 0x05, 0x07, 0x03, 0x03];

function buildSelfSignedCodeSigningCert(params: {
  commonName: string;
  validityYears: number;
}): { privateKeyPem: string; certificatePem: string } {
  const { publicKey, privateKey } = generateKeyPairSync("rsa", {
    modulusLength: 2048,
  });

  const spkiDer = publicKey.export({ type: "spki", format: "der" });
  const privateKeyPem = privateKey.export({ type: "pkcs8", format: "pem" }).toString();

  const serial = randomBytes(16);
  serial[0] = serial[0] & 0x7f || 0x01;

  const sigAlg = derSeq(derOid(OID_SHA256_WITH_RSA), derNull());
  const subject = derSeq(derSet(derSeq(derOid(OID_COMMON_NAME), derUtf8(params.commonName))));

  const notBefore = new Date(Date.now() - 60 * 60 * 1000);
  const notAfter = new Date(notBefore.getTime() + params.validityYears * 365 * 24 * 60 * 60 * 1000);
  const validity = derSeq(derGeneralizedTime(notBefore), derGeneralizedTime(notAfter));

  // Extensions required by expo-updates code signing:
  // - basicConstraints (critical): CA:FALSE
  // - keyUsage (critical): digitalSignature (bit 0 => 0x80 with 7 unused bits)
  // - extKeyUsage: id-kp-codeSigning (1.3.6.1.5.5.7.3.3)
  const basicConstraintsExt = derSeq(
    derOid(OID_BASIC_CONSTRAINTS),
    derBool(true),
    derOctetStr(derSeq()),
  );
  const keyUsageExt = derSeq(
    derOid(OID_KEY_USAGE),
    derBool(true),
    derOctetStr(derBitStr(Buffer.from([0x80]), 7)),
  );
  const extKeyUsageExt = derSeq(
    derOid(OID_EXT_KEY_USAGE),
    derOctetStr(derSeq(derOid(OID_ID_KP_CODE_SIGNING))),
  );
  const extensions = derCtx(3, derSeq(basicConstraintsExt, keyUsageExt, extKeyUsageExt));

  const tbsCertificate = derSeq(
    derCtx(0, derInt(Buffer.from([0x02]))), // X.509 v3
    derInt(serial),
    sigAlg,
    subject, // issuer === subject (self-signed)
    validity,
    subject,
    spkiDer,
    extensions,
  );

  const signature = cryptoSign("RSA-SHA256", tbsCertificate, privateKey);
  const certDer = derSeq(tbsCertificate, sigAlg, derBitStr(signature, 0));
  const certificatePem = toPem("CERTIFICATE", certDer);

  // Self-verify before returning
  const parsed = new X509Certificate(certificatePem);
  if (!parsed.verify(parsed.publicKey)) {
    throw new Error("Generated certificate failed self-signature verification");
  }
  const probe = Buffer.from("ripe-ota-keygen-check", "utf8");
  const probeSig = cryptoSign("RSA-SHA256", probe, privateKey);
  if (!cryptoVerify("RSA-SHA256", probe, parsed.publicKey, probeSig)) {
    throw new Error("Generated keypair failed sign/verify round-trip");
  }

  return { privateKeyPem, certificatePem };
}

function getArg(name: string): string | undefined {
  const idx = process.argv.indexOf(name);
  if (idx === -1) return undefined;
  return process.argv[idx + 1];
}

function main(): void {
  const force = process.argv.includes("--force");
  const outDir = path.resolve(getArg("--out-dir") ?? "certs");
  const commonName = getArg("--cn") ?? "Ripe OTA Signing (local)";
  const validityYearsRaw = Number.parseInt(getArg("--years") ?? "10", 10);
  const validityYears = Number.isFinite(validityYearsRaw) && validityYearsRaw > 0 ? validityYearsRaw : 10;

  const certPath = path.join(outDir, "ota-certificate.pem");
  const keyPath = path.join(outDir, "ota-private.pem");

  if (!force && (existsSync(certPath) || existsSync(keyPath))) {
    console.error(
      `Refusing to overwrite existing OTA cert/key in ${outDir}. Pass --force to regenerate.`,
    );
    process.exitCode = 1;
    return;
  }

  mkdirSync(outDir, { recursive: true });
  const { privateKeyPem, certificatePem } = buildSelfSignedCodeSigningCert({
    commonName,
    validityYears,
  });

  writeFileSync(certPath, certificatePem, "utf8");
  writeFileSync(keyPath, privateKeyPem, { encoding: "utf8", mode: 0o600 });

  const cert = new X509Certificate(certificatePem);
  console.log("Generated self-hosted OTA code-signing keypair:");
  console.log(`  Public cert (commit OK):   ${certPath}`);
  console.log(`  Private key (git-ignored): ${keyPath}`);
  console.log(`  Subject:                   ${cert.subject}`);
  console.log(`  Valid until:               ${cert.validTo}`);
  console.log(`  Fingerprint256:            ${cert.fingerprint256}`);
  console.log("\nNext step: set OTA_SIGNING_PRIVATE_KEY_PATH in server/.env:");
  console.log(`  OTA_SIGNING_PRIVATE_KEY_PATH=${keyPath}`);
}

main();
