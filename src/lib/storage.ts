import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * Supabase Storage adapter.
 *
 * The bucket is private: documents are never served from a public URL. Server
 * routes upload with the service role key and hand clients short-lived signed
 * URLs. The key must never reach the browser.
 *
 * The underlying client is a singleton so warm serverless instances reuse the
 * connection instead of rebuilding it on every request.
 */

export const STORAGE_BUCKET = process.env.SUPABASE_STORAGE_BUCKET ?? "fidelis-documents";

/** Max upload size enforced by the bucket (25 MB). */
export const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;

export const ALLOWED_UPLOAD_TYPES = [
  "image/png",
  "image/jpeg",
  "image/webp",
  "application/pdf",
] as const;

let cached: SupabaseClient | null | undefined;

export function storageConfigured(): boolean {
  return Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
}

export function getStorageClient(): SupabaseClient {
  if (cached) return cached;

  const url = process.env.SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceKey) {
    throw new Error(
      "Supabase Storage is not configured. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.",
    );
  }

  cached = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return cached;
}

export class StorageError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "StorageError";
  }
}

/**
 * Uploads a document to the private bucket and returns its object path.
 * Paths are caller-defined, e.g. `kyc/<userId>/<documentId>.pdf`.
 */
export async function uploadDocument(input: {
  path: string;
  data: ArrayBuffer;
  contentType: string;
}): Promise<{ path: string }> {
  if (input.data.byteLength === 0) {
    throw new StorageError("The file is empty.");
  }
  if (input.data.byteLength > MAX_UPLOAD_BYTES) {
    throw new StorageError("The file is larger than 25 MB.");
  }
  if (!ALLOWED_UPLOAD_TYPES.includes(input.contentType as (typeof ALLOWED_UPLOAD_TYPES)[number])) {
    throw new StorageError("Upload a PDF, PNG, JPEG or WebP file.");
  }

  const { error } = await getStorageClient()
    .storage.from(STORAGE_BUCKET)
    .upload(input.path, input.data, {
      contentType: input.contentType,
      upsert: false,
    });

  if (error) throw new StorageError(error.message);
  return { path: input.path };
}

/** Short-lived signed URL for staff review or a client re-download. */
export async function signedDocumentUrl(path: string, expiresInSeconds = 300): Promise<string> {
  const { data, error } = await getStorageClient()
    .storage.from(STORAGE_BUCKET)
    .createSignedUrl(path, expiresInSeconds);

  if (error || !data?.signedUrl) {
    throw new StorageError(error?.message ?? "Could not create a download link.");
  }
  return data.signedUrl;
}

export async function deleteDocument(path: string): Promise<void> {
  const { error } = await getStorageClient().storage.from(STORAGE_BUCKET).remove([path]);
  if (error) throw new StorageError(error.message);
}

/** Verifies the bucket is reachable and private. Used by admin diagnostics. */
export async function storageHealth(): Promise<{ ok: boolean; bucket: string; detail?: string }> {
  if (!storageConfigured()) {
    return { ok: false, bucket: STORAGE_BUCKET, detail: "not configured" };
  }

  const { data, error } = await getStorageClient().storage.getBucket(STORAGE_BUCKET);
  if (error || !data) {
    return { ok: false, bucket: STORAGE_BUCKET, detail: error?.message ?? "bucket missing" };
  }
  if (data.public) {
    return { ok: false, bucket: STORAGE_BUCKET, detail: "bucket must be private" };
  }
  return { ok: true, bucket: STORAGE_BUCKET };
}
