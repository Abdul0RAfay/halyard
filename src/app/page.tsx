import Link from "next/link";
import type { Metadata } from "next";
import { FlowPreview } from "@/components/flow-preview";
import { SiteFrame } from "@/components/site-frame";

export const metadata: Metadata = { title: "Halyard" };

const LINES = [
  ["Support", "A message from the widget is matched to a help article. A strong match sends the reply and marks the conversation waiting. Otherwise it is assigned."],
  ["Leads", "A form is checked, scored, and written to the lead register. The owner is told, and a follow-up is due the next day."],
  ["Email", "Incoming mail is filed as sales, support, billing, or other. Support opens a conversation. Sales updates a lead. Billing tells the owner."],
  ["Reporting", "Monday at 08:00 in the workspace timezone, the last seven days are summarised and left in the outbox."],
];

export default function HomePage() {
  return (
    <SiteFrame>
      <p className="small faint" style={{ marginBottom: 8 }}>For the people who run the desk</p>
      <h1 style={{ maxWidth: 640 }}>Workflow automation for small operations teams.</h1>
      <p className="lede muted">Support, leads, email, and the weekly report. You can see each step, and you can see what it did.</p>
      <div className="actions" style={{ margin: "18px 0 28px" }}>
        <Link className="btn-primary" href="/login">Sign in</Link>
        <Link className="btn" href="/templates">Templates</Link>
      </div>
      <FlowPreview />
      <p className="small muted">Support auto-reply. The yes path sends the article. The no path assigns a person.</p>
      <div className="stack" style={{ marginTop: 28 }}>
        {LINES.map(([title, text]) => (
          <div key={title} className="panel pad">
            <h2>{title}</h2>
            <p className="muted" style={{ margin: 0 }}>{text}</p>
          </div>
        ))}
      </div>
    </SiteFrame>
  );
}
