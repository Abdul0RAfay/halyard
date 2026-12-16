import { createHash, createSign, randomBytes } from "node:crypto";
import nodemailer from "nodemailer";
import { StepError } from "@/lib/engine/errors";

export type IntegrationState = {
  tables: { configured: true; label: "Connected" };
  sheets: { configured: boolean; label: string };
  email: { configured: boolean; label: string; provider: "resend" | "smtp" | null };
};

export function integrationState(): IntegrationState {
  const sheets = Boolean(process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL && process.env.GOOGLE_PRIVATE_KEY);
  const resend = Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);
  const smtp = Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS && process.env.EMAIL_FROM);
  return {
    tables: { configured: true, label: "Connected" },
    sheets: { configured: sheets, label: sheets ? "Connected" : "Not configured" },
    email: {
      configured: resend || smtp,
      provider: resend ? "resend" : smtp ? "smtp" : null,
      label: resend ? "Connected · Resend" : smtp ? "Connected · SMTP" : "Not configured",
    },
  };
}

function base64url(value: string): string {
  return Buffer.from(value).toString("base64url");
}

async function googleAccessToken(): Promise<string> {
  const email = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL;
  const key = process.env.GOOGLE_PRIVATE_KEY?.replace(/\\n/g, "\n");
  if (!email || !key) throw new Error("Google Sheets is not configured");
  const now = Math.floor(Date.now() / 1000);
  const header = base64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claim = base64url(JSON.stringify({
    iss: email,
    scope: "https://www.googleapis.com/auth/spreadsheets",
    aud: "https://oauth2.googleapis.com/token",
    iat: now,
    exp: now + 3600,
  }));
  const signer = createSign("RSA-SHA256");
  signer.update(`${header}.${claim}`);
  signer.end();
  const assertion = `${header}.${claim}.${signer.sign(key).toString("base64url")}`;
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion,
    }),
  });
  if (!response.ok) throw new Error(`Google token request failed (${response.status})`);
  const json = (await response.json()) as { access_token?: string };
  if (!json.access_token) throw new Error("Google token response had no access token");
  return json.access_token;
}

export async function appendSheet(input: {
  sheetId: string;
  tabName: string;
  values: string[];
}): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!integrationState().sheets.configured) return { ok: false, error: "not_configured" };
  if (!input.sheetId) return { ok: false, error: "No sheet id is saved on the connection." };
  try {
    const token = await googleAccessToken();
    const range = encodeURIComponent(`${input.tabName || "Sheet1"}!A1`);
    const response = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(input.sheetId)}/values/${range}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`,
      {
        method: "POST",
        headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
        body: JSON.stringify({ values: [input.values] }),
      },
    );
    if (!response.ok) {
      const detail = await response.text();
      return { ok: false, error: `Sheets append failed (${response.status}). ${detail.slice(0, 180)}` };
    }
    return { ok: true };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Sheets append failed" };
  }
}

export async function deliverEmail(input: { to: string; subject: string; body: string }): Promise<{ provider: "resend" | "smtp"; note: string }> {
  const state = integrationState();
  if (!state.email.configured || !state.email.provider) {
    throw new StepError("No email provider is configured", false);
  }
  if (state.email.provider === "resend") {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        authorization: `Bearer ${process.env.RESEND_API_KEY}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        from: process.env.EMAIL_FROM,
        to: [input.to],
        subject: input.subject,
        text: input.body,
      }),
    });
    if (!response.ok) {
      const detail = await response.text();
      throw new StepError(`Resend did not accept the message (${response.status}). ${detail.slice(0, 160)}`, response.status >= 500);
    }
    return { provider: "resend", note: "Accepted by Resend. A copy is in the Outbox." };
  }

  const port = Number(process.env.SMTP_PORT || 587);
  const transport = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure: port === 465,
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
  });
  try {
    await transport.sendMail({
      from: process.env.EMAIL_FROM,
      to: input.to,
      subject: input.subject,
      text: input.body,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "SMTP send failed";
    throw new StepError(message, true);
  }
  return { provider: "smtp", note: "Accepted by SMTP. A copy is in the Outbox." };
}

export function newWebhookSecret(): { secret: string; hash: string; prefix: string } {
  const secret = `hl_live_${randomBytes(18).toString("hex")}`;
  return { secret, hash: hashSecret(secret), prefix: `${secret.slice(0, 16)}…` };
}

export function hashSecret(secret: string): string {
  return createHash("sha256").update(secret).digest("hex");
}
