import path from "node:path";

try {
  process.loadEnvFile(path.join(process.cwd(), ".env"));
} catch {
  /* .env is optional */
}

/**
 * Verifies the Supabase credentials and makes sure the private documents bucket
 * exists. Safe to run repeatedly.
 *
 *   npm run storage:setup
 */
const BUCKET = process.env.SUPABASE_STORAGE_BUCKET ?? "fidelis-documents";
const ALLOWED_MIME_TYPES = [
  "image/png",
  "image/jpeg",
  "image/webp",
  "application/pdf",
];
const FILE_SIZE_LIMIT = "25MB";

async function main() {
  const url = process.env.SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceKey) {
    throw new Error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set in .env");
  }
  if (url.includes("/rest/v1")) {
    throw new Error(`SUPABASE_URL must be the project base URL, not ${url}`);
  }

  const { createClient } = await import("@supabase/supabase-js");
  const supabase = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: buckets, error } = await supabase.storage.listBuckets();
  if (error) {
    throw new Error(`Supabase rejected the credentials: ${error.message}`);
  }

  const existing = buckets.find((bucket) => bucket.name === BUCKET);

  if (existing) {
    console.log(`  Bucket "${BUCKET}" already exists (public: ${existing.public})`);
  } else {
    const { error: createError } = await supabase.storage.createBucket(BUCKET, {
      public: false,
      fileSizeLimit: FILE_SIZE_LIMIT,
      allowedMimeTypes: ALLOWED_MIME_TYPES,
    });
    if (createError) {
      throw new Error(`Could not create bucket "${BUCKET}": ${createError.message}`);
    }
    console.log(`  Created private bucket "${BUCKET}"`);
  }

  // Prove read access by issuing a short-lived signed URL for a missing object:
  // a 4xx "not found" means the bucket is reachable, an auth error is a failure.
  const { error: signError } = await supabase.storage
    .from(BUCKET)
    .createSignedUrl("health-check/missing.txt", 60);
  if (signError && /jwt|api key|unauthor/i.test(signError.message)) {
    throw new Error(`Storage auth failed: ${signError.message}`);
  }

  console.log("  Storage credentials verified");
  console.log("");
}

main().catch((error) => {
  console.error("");
  console.error("  Supabase setup failed:", error.message);
  console.error("");
  process.exitCode = 1;
});
