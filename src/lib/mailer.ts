import "server-only";
import { BRAND } from "@/lib/brand";
import { logger } from "@/lib/logger";

type MailInput = { to: string; subject: string; text: string; html?: string };

type SendResult = { ok: boolean; transport: string; id?: string; error?: string };

function fromAddress() {
  return process.env.MAIL_FROM || `${BRAND.short} <no-reply@${BRAND.domain}>`;
}

function hasResend() {
  return Boolean(process.env.RESEND_API_KEY?.trim());
}

function hasSmtp() {
  return Boolean(process.env.SMTP_HOST?.trim() && process.env.SMTP_USER?.trim() && process.env.SMTP_PASS?.trim());
}

async function sendWithResend(input: MailInput): Promise<SendResult> {
  const key = process.env.RESEND_API_KEY!.trim();
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: fromAddress(),
        to: [input.to.trim()],
        subject: input.subject,
        text: input.text,
        ...(input.html ? { html: input.html } : {}),
      }),
    });
    const data = (await res.json().catch(() => ({}))) as { id?: string; message?: string; name?: string };
    if (!res.ok) {
      const message = data?.message || data?.name || `HTTP ${res.status}`;
      logger.warn("email.resend_failed", { to: input.to, status: res.status, message });
      return { ok: false, transport: "resend", error: message };
    }
    logger.info("email.sent", { to: input.to, subject: input.subject, transport: "resend", id: data?.id });
    return { ok: true, transport: "resend", id: data?.id };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    logger.warn("email.resend_error", { to: input.to, error: message });
    return { ok: false, transport: "resend", error: message };
  }
}

async function sendWithSmtp(input: MailInput): Promise<SendResult> {
  try {
    const nodemailer = await import("nodemailer");
    const port = Number(process.env.SMTP_PORT || "587");
    const secure = String(process.env.SMTP_SECURE || "").toLowerCase() === "true" || port === 465;
    const transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST!.trim(),
      port,
      secure,
      auth: {
        user: process.env.SMTP_USER!.trim(),
        pass: process.env.SMTP_PASS!.trim(),
      },
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 15000,
    });

    const info = await transporter.sendMail({
      from: fromAddress(),
      to: input.to.trim(),
      subject: input.subject,
      text: input.text,
      ...(input.html ? { html: input.html } : {}),
    });

    const id = typeof (info as any)?.messageId === "string" ? (info as any).messageId : undefined;
    logger.info("email.sent", { to: input.to, subject: input.subject, transport: "smtp", id });
    return { ok: true, transport: "smtp", id };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    logger.warn("email.smtp_error", { to: input.to, error: message });
    return { ok: false, transport: "smtp", error: message };
  }
}

export async function sendEmail(input: MailInput): Promise<SendResult> {
  const to = input.to.trim();
  if (!to) return { ok: false, transport: "none", error: "missing recipient" };

  // Preferred: Resend. Fallback: SMTP (useful before a domain is verified / on hosts where Resend fails).
  if (hasResend()) {
    const resend = await sendWithResend({ ...input, to });
    if (resend.ok) return resend;
    if (hasSmtp()) {
      logger.warn("email.resend_fallback_smtp", { to, reason: resend.error });
      const smtp = await sendWithSmtp({ ...input, to });
      if (smtp.ok) return { ...smtp, error: undefined };
      return { ok: false, transport: "resend+smtp", error: smtp.error || resend.error };
    }
    return resend;
  }

  if (hasSmtp()) {
    return sendWithSmtp({ ...input, to });
  }

  // Dev/default sink: structured log (no external provider configured).
  logger.info("email.dev_sink", { to, subject: input.subject, text: input.text.slice(0, 500) });
  return { ok: true, transport: "dev-sink" };
}
