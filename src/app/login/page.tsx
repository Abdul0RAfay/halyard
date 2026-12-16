import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { LoginForm } from "@/components/login-form";
import { SiteFrame } from "@/components/site-frame";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage() {
  const session = await auth();
  if (session?.user) redirect("/app");
  return (
    <SiteFrame>
      <h1>Sign in</h1>
      <p className="muted">Use your workspace email. Sample accounts fill the form for you.</p>
      <LoginForm />
    </SiteFrame>
  );
}
