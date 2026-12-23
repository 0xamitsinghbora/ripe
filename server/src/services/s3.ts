import { S3Client } from "@aws-sdk/client-s3";

export type S3Config = {
  endpoint?: string;
  /** Optional public URL used in presigned URLs returned to clients (defaults to `endpoint`). */
  publicEndpoint?: string;
  region: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
  forcePathStyle?: boolean;
};

/**
 * Shared S3/R2 client configured with `WHEN_REQUIRED` checksums so presigned
 * PUTs work cleanly against RustFS, MinIO, and Cloudflare R2 without extra
 * CRC32 query params (see ISSUE-0115).
 */
export function createS3Client(config: S3Config, endpointOverride?: string): S3Client {
  return new S3Client({
    region: config.region,
    endpoint: endpointOverride ?? config.endpoint,
    forcePathStyle: config.forcePathStyle ?? Boolean(config.endpoint),
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
    credentials: {
      accessKeyId: config.accessKeyId,
      secretAccessKey: config.secretAccessKey,
    },
  });
}
