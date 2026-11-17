import bcrypt from "bcryptjs";

const ROUNDS = 10;

export async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, ROUNDS);
}

export async function verifyPassword(plain: string, hash: string): Promise<boolean> {
  try {
    return await bcrypt.compare(plain, hash);
  } catch {
    return false;
  }
}

/** Lightweight strength gate used by the UI and API validation. */
export function passwordIssues(password: string): string[] {
  const issues: string[] = [];
  if (password.length < 8) issues.push("Use at least 8 characters");
  if (!/[A-Z]/.test(password)) issues.push("Add an uppercase letter");
  if (!/[a-z]/.test(password)) issues.push("Add a lowercase letter");
  if (!/[0-9]/.test(password)) issues.push("Add a number");
  return issues;
}
