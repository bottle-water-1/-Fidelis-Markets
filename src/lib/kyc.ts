import crypto from "node:crypto";
import { and, desc, eq, ilike, inArray, or, sql, type SQL } from "drizzle-orm";
import {
  kycApplications,
  kycDocuments,
  users,
  userProfiles,
  type KycApplicationRow,
  type KycDocumentRow,
} from "@/db/schema";
import type { Db, Executor } from "@/db/client";
import { queryRows } from "@/db/client";

export const KYC_STATUSES = [
  "draft",
  "submitted",
  "in_review",
  "approved",
  "rejected",
] as const;

export type KycStatus = (typeof KYC_STATUSES)[number];

export const KYC_DOCUMENT_TYPES = ["passport", "national_id", "drivers_license"] as const;
export type KycDocumentType = (typeof KYC_DOCUMENT_TYPES)[number];

export const KYC_DOCUMENT_TYPE_LABELS: Record<KycDocumentType, string> = {
  passport: "Passport",
  national_id: "National ID card",
  drivers_license: "Driver's licence",
};

export type KycDocumentInput = {
  kind: KycDocumentType;
  side: "front" | "back" | "single";
  storageKey: string | null;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
};

export type KycApplicationInput = {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  dob: string;
  addressLine1: string;
  addressLine2?: string | null;
  city: string;
  state?: string | null;
  country: string;
  nationality: string;
  documentType: KycDocumentType;
  socialHandle?: string | null;
};

export type KycDocumentRecord = {
  id: string;
  kind: string;
  side: string;
  storageKey: string | null;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  uploadedAt: string;
};

export type KycApplicationRecord = {
  id: string;
  userId: string;
  status: KycStatus;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  dob: string;
  addressLine1: string;
  addressLine2: string | null;
  city: string;
  state: string | null;
  country: string;
  nationality: string;
  documentType: KycDocumentType;
  socialHandle: string | null;
  submittedAt: string | null;
  decidedAt: string | null;
  reviewerId: string | null;
  decisionReason: string | null;
  resubmissionCount: number;
  createdAt: string;
  updatedAt: string;
  documents: KycDocumentRecord[];
};

export type KycQueueRow = KycApplicationRecord & {
  userEmail: string;
  displayName: string;
  countryOfResidence: string | null;
  documentCount: number;
};

export type KycQueueFilter = {
  status?: string;
  search?: string;
  limit?: number;
  offset?: number;
};

export type KycStats = {
  pending: number;
  approved: number;
  rejected: number;
  total: number;
  approvalRate: number;
};

export class KycError extends Error {
  code:
    | "not_found"
    | "invalid_state"
    | "already_submitted"
    | "already_approved"
    | "missing_documents"
    | "invalid_reason";

  constructor(code: KycError["code"], message: string) {
    super(message);
    this.name = "KycError";
    this.code = code;
  }
}

const iso = (value: Date | null) => (value ? new Date(value).toISOString() : null);

function mapDocument(row: KycDocumentRow): KycDocumentRecord {
  return {
    id: row.id,
    kind: row.kind,
    side: row.side,
    storageKey: row.storageKey,
    fileName: row.fileName,
    mimeType: row.mimeType,
    sizeBytes: Number(row.sizeBytes),
    uploadedAt: row.uploadedAt.toISOString(),
  };
}

function mapApplication(row: KycApplicationRow, documents: KycDocumentRow[]): KycApplicationRecord {
  return {
    id: row.id,
    userId: row.userId,
    status: row.status as KycStatus,
    firstName: row.firstName,
    lastName: row.lastName,
    email: row.email,
    phone: row.phone,
    dob: row.dob,
    addressLine1: row.addressLine1,
    addressLine2: row.addressLine2,
    city: row.city,
    state: row.state,
    country: row.country,
    nationality: row.nationality,
    documentType: row.documentType as KycDocumentType,
    socialHandle: row.socialHandle,
    submittedAt: iso(row.submittedAt),
    decidedAt: iso(row.decidedAt),
    reviewerId: row.reviewerId,
    decisionReason: row.decisionReason,
    resubmissionCount: row.resubmissionCount,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    documents: documents.map(mapDocument),
  };
}

async function documentsForApplications(
  exec: Executor,
  applicationIds: string[],
): Promise<Map<string, KycDocumentRow[]>> {
  const grouped = new Map<string, KycDocumentRow[]>();
  if (applicationIds.length === 0) return grouped;

  const rows = await exec
    .select()
    .from(kycDocuments)
    .where(inArray(kycDocuments.applicationId, applicationIds))
    .orderBy(kycDocuments.uploadedAt);

  for (const row of rows) {
    const list = grouped.get(row.applicationId) ?? [];
    list.push(row);
    grouped.set(row.applicationId, list);
  }
  return grouped;
}

/** Latest application for a client, including its uploaded documents. */
export async function getCurrentKycApplication(
  exec: Executor,
  userId: string,
): Promise<KycApplicationRecord | null> {
  const rows = await exec
    .select()
    .from(kycApplications)
    .where(eq(kycApplications.userId, userId))
    .orderBy(desc(kycApplications.createdAt))
    .limit(1);

  const row = rows[0];
  if (!row) return null;

  const documents = await exec
    .select()
    .from(kycDocuments)
    .where(eq(kycDocuments.applicationId, row.id))
    .orderBy(kycDocuments.uploadedAt);

  return mapApplication(row, documents);
}

export async function getKycApplication(
  exec: Executor,
  applicationId: string,
): Promise<KycApplicationRecord | null> {
  const rows = await exec
    .select()
    .from(kycApplications)
    .where(eq(kycApplications.id, applicationId))
    .limit(1);

  const row = rows[0];
  if (!row) return null;

  const documents = await exec
    .select()
    .from(kycDocuments)
    .where(eq(kycDocuments.applicationId, row.id))
    .orderBy(kycDocuments.uploadedAt);

  return mapApplication(row, documents);
}

export async function kycStatusForUser(
  exec: Executor,
  userId: string,
): Promise<KycStatus | "not_started"> {
  const rows = await exec
    .select({ status: kycApplications.status })
    .from(kycApplications)
    .where(eq(kycApplications.userId, userId))
    .orderBy(desc(kycApplications.createdAt))
    .limit(1);
  return (rows[0]?.status as KycStatus | undefined) ?? "not_started";
}

export async function isKycApproved(exec: Executor, userId: string): Promise<boolean> {
  return (await kycStatusForUser(exec, userId)) === "approved";
}

export class KycGateError extends Error {
  status: string;
  constructor(status: string) {
    super(
      status === "not_started"
        ? "Complete identity verification to use this feature."
        : `Identity verification is ${status.replaceAll("_", " ")}. Approved status is required for this feature.`,
    );
    this.name = "KycGateError";
    this.status = status;
  }
}

/**
 * Feature gate used by state-changing money routes. The boolean config keys
 * `kyc_required_for_*` default to true so the demo is conservative by default.
 */
export async function requireKycFor(
  exec: Executor,
  userId: string,
  feature: "withdrawals" | "plans" | "loans" | "trading" | "copy" | "bots",
): Promise<void> {
  const key = `kyc_required_for_${feature}`;
  const rows = await queryRows<{ value: string }>(
    exec,
    sql`select value from settings where key = ${key}`,
  );
  const required = rows[0]?.value !== "false";
  if (!required) return;
  const status = await kycStatusForUser(exec, userId);
  if (status !== "approved") throw new KycGateError(status);
}

function queueWhere(filter: KycQueueFilter): SQL | undefined {
  const clauses: SQL[] = [];
  if (filter.status && filter.status !== "all") {
    if (filter.status === "open") {
      clauses.push(inArray(kycApplications.status, ["submitted", "in_review"]));
    } else {
      clauses.push(eq(kycApplications.status, filter.status));
    }
  }
  if (filter.search?.trim()) {
    const needle = `%${filter.search.trim()}%`;
    const search = or(
      ilike(kycApplications.email, needle),
      ilike(kycApplications.firstName, needle),
      ilike(kycApplications.lastName, needle),
      ilike(userProfiles.displayName, needle),
    );
    if (search) clauses.push(search);
  }
  if (clauses.length === 0) return undefined;
  return and(...clauses);
}

export async function listKycQueue(
  exec: Executor,
  filter: KycQueueFilter = {},
): Promise<{ applications: KycQueueRow[]; total: number }> {
  const limit = Math.min(Math.max(filter.limit ?? 25, 1), 100);
  const offset = Math.max(filter.offset ?? 0, 0);
  const where = queueWhere(filter);

  const rows = await exec
    .select({
      application: kycApplications,
      userEmail: users.email,
      displayName: userProfiles.displayName,
      countryOfResidence: userProfiles.country,
      documentCount: sql<number>`(
        select count(*)::int from kyc_documents d where d.application_id = ${kycApplications.id}
      )`,
    })
    .from(kycApplications)
    .innerJoin(users, eq(users.id, kycApplications.userId))
    .leftJoin(userProfiles, eq(userProfiles.userId, users.id))
    .where(where)
    .orderBy(sql`${kycApplications.submittedAt} desc nulls last`, desc(kycApplications.createdAt))
    .limit(limit)
    .offset(offset);

  const countRows = await exec
    .select({ count: sql<number>`count(*)::int` })
    .from(kycApplications)
    .innerJoin(users, eq(users.id, kycApplications.userId))
    .leftJoin(userProfiles, eq(userProfiles.userId, users.id))
    .where(where);

  const grouped = await documentsForApplications(
    exec,
    rows.map((row) => row.application.id),
  );

  return {
    applications: rows.map((row) => ({
      ...mapApplication(row.application, grouped.get(row.application.id) ?? []),
      userEmail: row.userEmail,
      displayName: row.displayName ?? `${row.application.firstName} ${row.application.lastName}`,
      countryOfResidence: row.countryOfResidence,
      documentCount: Number(row.documentCount ?? 0),
    })),
    total: Number(countRows[0]?.count ?? 0),
  };
}

export async function kycStats(exec: Executor): Promise<KycStats> {
  const rows = await exec
    .select({
      pending: sql<number>`count(*) filter (where ${kycApplications.status} in ('submitted', 'in_review'))::int`,
      approved: sql<number>`count(*) filter (where ${kycApplications.status} = 'approved')::int`,
      rejected: sql<number>`count(*) filter (where ${kycApplications.status} = 'rejected')::int`,
      total: sql<number>`count(*)::int`,
    })
    .from(kycApplications);

  const row = rows[0];
  const approved = Number(row?.approved ?? 0);
  const rejected = Number(row?.rejected ?? 0);
  const decided = approved + rejected;

  return {
    pending: Number(row?.pending ?? 0),
    approved,
    rejected,
    total: Number(row?.total ?? 0),
    approvalRate: decided > 0 ? Math.round((approved / decided) * 100) : 0,
  };
}

export type SubmitKycInput = {
  userId: string;
  data: KycApplicationInput;
  documents: KycDocumentInput[];
};

/**
 * Creates or resubmits a KYC application. Rejected applications are recycled
 * in place and the resubmission counter increments, preserving one current row
 * per client while keeping the decision history in the audit trail.
 */
export async function submitKycApplication(
  db: Db,
  input: SubmitKycInput,
): Promise<KycApplicationRecord> {
  if (input.documents.length === 0) {
    throw new KycError("missing_documents", "Upload at least one identity document.");
  }

  const id = await db.transaction(async (tx) => {
    const latestRows = await tx
      .select()
      .from(kycApplications)
      .where(eq(kycApplications.userId, input.userId))
      .orderBy(desc(kycApplications.createdAt))
      .limit(1)
      .for("update");

    const latest = latestRows[0];
    if (latest?.status === "approved") {
      throw new KycError("already_approved", "Your identity is already verified.");
    }
    if (latest?.status === "submitted" || latest?.status === "in_review") {
      throw new KycError(
        "already_submitted",
        "Your application is already with our compliance team.",
      );
    }

    const now = new Date();
    const values = {
      firstName: input.data.firstName,
      lastName: input.data.lastName,
      email: input.data.email.toLowerCase(),
      phone: input.data.phone,
      dob: input.data.dob,
      addressLine1: input.data.addressLine1,
      addressLine2: input.data.addressLine2 ?? null,
      city: input.data.city,
      state: input.data.state ?? null,
      country: input.data.country,
      nationality: input.data.nationality,
      documentType: input.data.documentType,
      socialHandle: input.data.socialHandle?.trim() || null,
    };

    let applicationId: string;

    if (latest) {
      applicationId = latest.id;
      await tx
        .update(kycApplications)
        .set({
          ...values,
          status: "submitted",
          submittedAt: now,
          decidedAt: null,
          reviewerId: null,
          decisionReason: null,
          resubmissionCount:
            latest.status === "rejected" ? latest.resubmissionCount + 1 : latest.resubmissionCount,
          updatedAt: now,
        })
        .where(eq(kycApplications.id, applicationId));
      await tx.delete(kycDocuments).where(eq(kycDocuments.applicationId, applicationId));
    } else {
      applicationId = crypto.randomUUID();
      await tx.insert(kycApplications).values({
        id: applicationId,
        userId: input.userId,
        status: "submitted",
        submittedAt: now,
        ...values,
      });
    }

    await tx.insert(kycDocuments).values(
      input.documents.map((document) => ({
        id: crypto.randomUUID(),
        applicationId,
        userId: input.userId,
        kind: document.kind,
        side: document.side,
        storageKey: document.storageKey,
        fileName: document.fileName,
        mimeType: document.mimeType,
        sizeBytes: document.sizeBytes,
        uploadedAt: now,
      })),
    );

    return applicationId;
  });

  const application = await getKycApplication(db, id);
  if (!application) throw new KycError("not_found", "Application was not saved.");
  return application;
}

export type ReviewKycInput = {
  applicationId: string;
  decision: "approved" | "rejected";
  reason?: string | null;
  reviewerId: string;
};

export async function reviewKycApplication(
  db: Db,
  input: ReviewKycInput,
): Promise<KycApplicationRecord> {
  if (input.decision === "rejected" && !input.reason?.trim()) {
    throw new KycError("invalid_reason", "Give the client a reason for the rejection.");
  }

  await db.transaction(async (tx) => {
    const rows = await tx
      .select()
      .from(kycApplications)
      .where(eq(kycApplications.id, input.applicationId))
      .limit(1)
      .for("update");

    const application = rows[0];
    if (!application) throw new KycError("not_found", "Application not found.");
    if (application.status !== "submitted" && application.status !== "in_review") {
      throw new KycError("invalid_state", "This application has already been decided.");
    }

    await tx
      .update(kycApplications)
      .set({
        status: input.decision,
        decidedAt: new Date(),
        reviewerId: input.reviewerId,
        decisionReason: input.reason?.trim() || null,
        updatedAt: new Date(),
      })
      .where(eq(kycApplications.id, input.applicationId));
  });

  const application = await getKycApplication(db, input.applicationId);
  if (!application) throw new KycError("not_found", "Application not found.");
  return application;
}

export async function getKycDocument(
  exec: Executor,
  documentId: string,
): Promise<{ document: KycDocumentRecord; userId: string } | null> {
  const rows = await exec
    .select({ document: kycDocuments, userId: kycDocuments.userId })
    .from(kycDocuments)
    .where(eq(kycDocuments.id, documentId))
    .limit(1);

  const row = rows[0];
  if (!row) return null;
  return { document: mapDocument(row.document), userId: row.userId };
}

export function kycStatusLabel(status: KycStatus | "not_started"): string {
  const labels: Record<KycStatus | "not_started", string> = {
    not_started: "Not started",
    draft: "Draft",
    submitted: "Submitted",
    in_review: "In review",
    approved: "Verified",
    rejected: "Action required",
  };
  return labels[status];
}
