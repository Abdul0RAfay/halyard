import Link from "next/link";
import { connectDB } from "@/lib/db";
import { requireWorkspace } from "@/lib/server/session";
import { DataTable, TableRow } from "@/lib/server/models";
import { Empty, PageHead } from "@/components/ui";

export default async function TablesPage() {
  const { user } = await requireWorkspace();
  await connectDB();
  const tables = await DataTable.find({ workspaceId: user.workspaceId }).sort({ name: 1 }).lean();
  const counts = await Promise.all(tables.map((table) => TableRow.countDocuments({ tableId: table._id })));

  return (
    <div>
      <PageHead title="Tables" text="Rows written by workflows land here. Google Sheets is optional and does not replace this table." />
      {tables.length === 0 ? <Empty title="No tables yet" text="The lead intake workflow creates a Lead register the first time it adds a row." /> : (
        <table className="data">
          <thead><tr><th>Name</th><th>Rows</th></tr></thead>
          <tbody>
            {tables.map((table, index) => (
              <tr key={String(table._id)}>
                <td><Link href={`/app/tables/${String(table._id)}`}>{table.name}</Link></td>
                <td className="nums">{counts[index]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
