import { connectDB } from "@/lib/db";
import { can } from "@/lib/permissions";
import { requireWorkspace } from "@/lib/server/session";
import { EmailRule } from "@/lib/server/models";
import { RulesForm } from "@/components/record-forms";
import { PageHead } from "@/components/ui";

export default async function RulesPage() {
  const { user } = await requireWorkspace();
  await connectDB();
  const rules = await EmailRule.find({ workspaceId: user.workspaceId }).sort({ position: 1 }).lean();
  const map: Record<string, string> = {};
  for (const rule of rules) map[rule.category] = rule.keywords.join(", ");

  return (
    <div>
      <PageHead title="Email rules" text="Keywords decide the category. The first strong match wins. No match is filed as Other, low priority." />
      {can(user.role, "queue.write") ? <RulesForm rules={map} /> : (
        <ul>
          {rules.map((rule) => <li key={String(rule._id)}><strong>{rule.category}</strong> · {rule.keywords.join(", ")}</li>)}
        </ul>
      )}
    </div>
  );
}
