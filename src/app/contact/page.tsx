import type { Metadata } from "next";
import { PublicForm } from "@/components/public-form";
import { SiteFrame } from "@/components/site-frame";

export const metadata: Metadata = { title: "Contact" };

export default function ContactPage() {
  return (
    <SiteFrame>
      <h1>Contact</h1>
      <p className="muted">This goes to Marlow & Finch through the lead intake workflow, as a contact enquiry.</p>
      <PublicForm kind="contact" />
    </SiteFrame>
  );
}
