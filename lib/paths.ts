import path from "node:path";

export function dataDir(): string {
  return process.env.HKJC_DATA_DIR || path.join(process.cwd(), "data");
}

export function cacheDir(): string {
  return path.join(dataDir(), "cache");
}

export function sampleDir(): string {
  return process.env.HKJC_SAMPLE_DIR || path.join(process.cwd(), "data", "samples");
}
