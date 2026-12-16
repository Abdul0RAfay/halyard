import type { Metadata } from "next";
import { PublicForm } from "@/components/public-form";
import { SiteFrame } from "@/components/site-frame";

export const metadata: Metadata = { title: "Support" };

export default async function SupportFormPage({ params }: { params: Promise<{ workspace: string }> }) {
  const { workspace } = await params;
  return (
    <SiteFrame>
      <h1>Write to the desk</h1>
      <p className="muted">If a help article matches, you get that reply. If it does not, a person is assigned.</p>
      <PublicForm kind="support" slug={workspace} />
    </SiteFrame>
  );
}
