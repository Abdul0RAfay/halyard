import type { Metadata } from "next";
import { PublicForm } from "@/components/public-form";
import { SiteFrame } from "@/components/site-frame";

export const metadata: Metadata = { title: "Lead form" };

export default async function LeadFormPage({ params }: { params: Promise<{ workspace: string }> }) {
  const { workspace } = await params;
  return (
    <SiteFrame>
      <h1>Tell us about the work</h1>
      <p className="muted">Name, email, and a short note are enough. Sending twice does not create two leads.</p>
      <PublicForm kind="lead" slug={workspace} />
    </SiteFrame>
  );
}
