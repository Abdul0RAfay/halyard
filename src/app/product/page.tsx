import type { Metadata } from "next";
import { SiteFrame } from "@/components/site-frame";

export const metadata: Metadata = { title: "Product" };

export default function ProductPage() {
  return (
    <SiteFrame>
      <h1>What the team uses every day</h1>
      <p className="lede muted">Halyard is the workspace. Someone sets the workflows up. The operators run the queues. A viewer can read the report without being able to change anything.</p>
      <div className="stack" style={{ marginTop: 24 }}>
        <section className="panel pad">
          <h2>Workflows that run</h2>
          <p className="muted">A workflow is a trigger and a set of steps. Publishing checks that there is one trigger, every step can be reached, nothing loops, and the required fields are filled. The published version stays as it was. Draft edits do not change it.</p>
        </section>
        <section className="panel pad">
          <h2>Runs you can read</h2>
          <p className="muted">Each run keeps the input, output, and error of every step. A failed step can be retried without repeating a lead, a table row, or an outbox message that already succeeded. A branch takes one path. The other path is marked skipped.</p>
        </section>
        <section className="panel pad">
          <h2>Queues</h2>
          <p className="muted">Support conversations, leads, processed email, tasks, and the outbox live in the workspace. If Google Sheets or an email provider is not connected, the row and the message still land in Halyard. The connections page says which mode is active.</p>
        </section>
        <section className="panel pad">
          <h2>Two roles besides the owner</h2>
          <p className="muted">An operator can work the queues and run a workflow. They cannot publish, archive, or change connections. A viewer can read. Public forms do not require a sign-in.</p>
        </section>
      </div>
    </SiteFrame>
  );
}
