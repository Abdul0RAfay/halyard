import type { Metadata } from "next";
import Link from "next/link";
import { SiteFrame } from "@/components/site-frame";

export const metadata: Metadata = { title: "Pricing" };

const TIERS = [
  ["Starter", "$1,800 setup", "$420 a month", "One workspace, the four workflows, and email kept in the outbox until a provider is connected."],
  ["Team", "$3,600 setup", "$860 a month", "Two workspaces, the Monday report, and a viewer seat for someone who only reads."],
  ["Retainer", "$6,400 setup", "$1,500 a month", "The person who built the workflows stays on the account. Changes are agreed in writing each month."],
];

export default function PricingPage() {
  return (
    <SiteFrame>
      <h1>Setup, then a monthly fee</h1>
      <p className="lede muted">Setup is the workflow build. The monthly fee is for keeping the workflows, the articles, and the queues in order.</p>
      <div style={{ marginTop: 12 }}>
        {TIERS.map(([name, setup, monthly, text]) => (
          <div key={name} className="price-row">
            <strong>{name}</strong>
            <span className="muted">{text}</span>
            <span className="nums">{setup}<br />{monthly}</span>
          </div>
        ))}
      </div>
      <p style={{ marginTop: 20 }}><Link href="/contact">Ask about a workspace</Link></p>
    </SiteFrame>
  );
}
