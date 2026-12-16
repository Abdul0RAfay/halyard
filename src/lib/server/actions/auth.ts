"use server";

import { AuthError } from "next-auth";
import { signIn, signOut } from "@/auth";
import { isNextRedirect, publicError } from "@/lib/public-error";

export async function signInAction(_state: { error?: string } | undefined, formData: FormData): Promise<{ error?: string }> {
  const email = String(formData.get("email") ?? "");
  const password = String(formData.get("password") ?? "");
  try {
    await signIn("credentials", { email, password, redirectTo: "/app" });
    return {};
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    if (error instanceof AuthError) {
      const cause = publicError(error, "");
      if (cause.includes("database")) return { error: cause };
      return { error: "That email and password don't match." };
    }
    const message = publicError(error, "Sign-in failed.");
    return { error: message.includes("database") ? message : "That email and password don't match." };
  }
}

export async function signOutAction() {
  await signOut({ redirectTo: "/login" });
}
