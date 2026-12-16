"use server";

import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";
import { connectDB } from "@/lib/db";
import { fieldErrors, inviteSchema, workspaceSchema } from "@/lib/forms";
import { denied, requireUser } from "@/lib/server/session";
import type { ActionResult } from "@/lib/server/action-result";
import { newWebhookSecret } from "@/lib/server/integrations";
import { Connection, User, WebhookKey, Workspace } from "@/lib/server/models";
import { seedDemo } from "@/lib/server/seed";

export async function updateWorkspace(formData: FormData): Promise<ActionResult> {
  const user = await requireUser();
  if (denied(user.role, "settings.write")) return { ok: false, error: "Your role can't change the workspace." };
  const parsed = workspaceSchema.safeParse({ name: formData.get("name"), timezone: formData.get("timezone") });
  if (!parsed.success) return { ok: false, error: "Check the workspace fields.", fieldErrors: fieldErrors(parsed.error) };
  try {
    Intl.DateTimeFormat("en-GB", { timeZone: parsed.data.timezone }).format(new Date());
  } catch {
    return { ok: false, error: "That timezone is not recognised.", fieldErrors: { timezone: "Use an IANA name such as Asia/Karachi." } };
  }
  await connectDB();
  await Workspace.updateOne({ _id: user.workspaceId }, { $set: { name: parsed.data.name, timezone: parsed.data.timezone } });
  revalidatePath("/app/settings");
  return { ok: true, message: "Workspace saved." };
}

export async function inviteMember(formData: FormData): Promise<ActionResult<{ password: string }>> {
  const user = await requireUser();
  if (denied(user.role, "settings.write")) return { ok: false, error: "Your role can't invite people." };
  const parsed = inviteSchema.safeParse({
    name: formData.get("name"),
    email: formData.get("email"),
    role: formData.get("role"),
  });
  if (!parsed.success) return { ok: false, error: "Check the member fields.", fieldErrors: fieldErrors(parsed.error) };
  await connectDB();
  const email = parsed.data.email.toLowerCase();
  const existing = await User.findOne({ email }).lean();
  if (existing) return { ok: false, error: "That email already has an account.", fieldErrors: { email: "Already in use." } };
  const password = `Halyard-${Math.random().toString(36).slice(2, 8)}`;
  await User.create({
    workspaceId: user.workspaceId,
    name: parsed.data.name,
    email,
    role: parsed.data.role,
    passwordHash: await bcrypt.hash(password, 10),
  });
  revalidatePath("/app/settings");
  return { ok: true, message: "Member added. The password is shown once.", data: { password } };
}

export async function createWebhookKey(formData: FormData): Promise<ActionResult<{ secret: string }>> {
  const user = await requireUser();
  if (denied(user.role, "settings.write")) return { ok: false, error: "Your role can't create webhook keys." };
  const label = String(formData.get("label") ?? "").trim();
  if (!label) return { ok: false, error: "Give the key a label.", fieldErrors: { label: "Enter a label." } };
  await connectDB();
  const minted = newWebhookSecret();
  await WebhookKey.create({ workspaceId: user.workspaceId, label, prefix: minted.prefix, hash: minted.hash });
  revalidatePath("/app/settings");
  return { ok: true, message: "Key created. Copy it now; it is not shown again.", data: { secret: minted.secret } };
}

export async function saveSheetConnection(formData: FormData): Promise<ActionResult> {
  const user = await requireUser();
  if (denied(user.role, "connection.write")) return { ok: false, error: "Your role can't change connections." };
  const sheetId = String(formData.get("sheetId") ?? "").trim();
  const tabName = String(formData.get("tabName") ?? "").trim() || "Sheet1";
  await connectDB();
  await Connection.findOneAndUpdate(
    { workspaceId: user.workspaceId, type: "sheets" },
    { workspaceId: user.workspaceId, type: "sheets", config: { sheetId, tabName } },
    { upsert: true },
  );
  revalidatePath("/app/connections");
  return { ok: true, message: sheetId ? "Sheet id saved. Rows still land in the in-app table either way." : "Sheet id cleared." };
}

export async function resetDemoData(): Promise<ActionResult> {
  const user = await requireUser();
  if (denied(user.role, "settings.write")) return { ok: false, error: "Only an owner can reset the sample workspaces." };
  await connectDB();
  const workspace = await Workspace.findById(user.workspaceId).lean();
  if (!workspace || !["marlow-finch", "cedar-home"].includes(workspace.slug)) {
    return { ok: false, error: "Reset is only available for the Marlow & Finch and Cedar Home Services workspaces." };
  }
  await seedDemo();
  revalidatePath("/app");
  return { ok: true, message: "Sample workspaces reloaded. Sign in again if your session belonged to a replaced user." };
}
