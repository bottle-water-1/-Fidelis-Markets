import "server-only";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { config } from "@/lib/config";

/**
 * Document storage adapter.
 *
 * When `config.documentStorage` is "supabase" (live mode, Vercel/Netlify/AWS Lambda
 * in auto mode, or explicit DOCUMENT_STORAGE=supabase), uploads go to a private Supabase
 * bucket. Otherwise ("local", the default on a local mock-mode machine) uploads
 * are written under `data/demo-uploads`. Documents are only served after
 * authorisation in either mode.
 */

export const STORAGE_BUCKET = (process.env.SUPABASE_STORAGE_BUCKET || "").trim() || "fidelis-documents";
const DEMO_BUCKET = "demo-local";

function useSupabaseStorage(): boolean {
  return config.documentStorage === "supabase";
}

/** Max upload size enforced by the bucket (25 MB). */
export const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;

export const ALLOWED_UPLOAD_TYPES = [
  "image/png",
  "image/jpeg",
  "image/webp",
  "application/pdf",
] as const;

let cached: SupabaseClient | null | undefined;

function demoUploadRoot(): string {
  return path.resolve(process.env.DEMO_UPLOAD_DIR ?? path.join(process.cwd(), "data", "demo-uploads"));
}

/** Resolves a caller-supplied object key inside the demo upload root. */
function demoObjectPath(key: string): string {
  const normalized = path.posix.normalize(key.replace(/\\/g, "/"));
  if (!normalized || normalized === "." || normalized.includes("..") || path.posix.isAbsolute(normalized)) {
    throw new StorageError("Invalid document path.");
  }
  const root = demoUploadRoot();
  const full = path.resolve(root, normalized);
  if (full !== root && !full.startsWith(root + path.sep)) {
    throw new StorageError("Invalid document path.");
  }
  return full;
}

export function storageConfigured(): boolean {
  if (!useSupabaseStorage()) return true;
  return Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
}

export function getStorageClient(): SupabaseClient {
  if (cached) return cached;

  const url = process.env.SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceKey) {
    throw new StorageError(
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
 * Uploads a document and returns its object path.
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

  if (!useSupabaseStorage()) {
    const full = demoObjectPath(input.path);
    await mkdir(path.dirname(full), { recursive: true });
    try {
      await writeFile(full, Buffer.from(input.data), { flag: "wx" });
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "EEXIST") {
        throw new StorageError("A document with this path already exists.");
      }
      throw error;
    }
    return { path: input.path };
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

/** Short-lived URL for staff review or a client re-download. */
export async function signedDocumentUrl(path: string, expiresInSeconds = 300): Promise<string> {
  if (!useSupabaseStorage()) {
    const full = demoObjectPath(path);
    await readFile(full);
    const params = new URLSearchParams({
      path,
      expires: String(Math.floor(Date.now() / 1000) + expiresInSeconds),
    });
    return `/api/demo/documents?${params.toString()}`;
  }

  const { data, error } = await getStorageClient()
    .storage.from(STORAGE_BUCKET)
    .createSignedUrl(path, expiresInSeconds);

  if (error || !data?.signedUrl) {
    throw new StorageError(error?.message ?? "Could not create a download link.");
  }
  return data.signedUrl;
}

/** Reads a mock-mode document for the authenticated demo document route. */
export async function readDemoDocument(key: string): Promise<{ data: Buffer; contentType: string }> {
  if (useSupabaseStorage()) {
    throw new StorageError("Local document storage is disabled when Supabase document storage is active.");
  }
  const full = demoObjectPath(key);
  const data = await readFile(full);
  const extension = path.posix.extname(key).toLowerCase();
  const contentType: Record<string, string> = {
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp",
    ".pdf": "application/pdf",
  };
  return { data, contentType: contentType[extension] ?? "application/octet-stream" };
}

export async function deleteDocument(key: string): Promise<void> {
  if (!useSupabaseStorage()) {
    try {
      await unlink(demoObjectPath(key));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    }
    return;
  }
  const { error } = await getStorageClient().storage.from(STORAGE_BUCKET).remove([key]);
  if (error) throw new StorageError(error.message);
}

/** Verifies the bucket is reachable and private. Used by admin diagnostics. */
export async function storageHealth(): Promise<{ ok: boolean; bucket: string; detail?: string }> {
  if (!useSupabaseStorage()) {
    return { ok: true, bucket: DEMO_BUCKET, detail: "local upload directory" };
  }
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
