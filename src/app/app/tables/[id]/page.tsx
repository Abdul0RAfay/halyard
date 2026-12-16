import { notFound } from "next/navigation";
import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { can } from "@/lib/permissions";
import { requireWorkspace } from "@/lib/server/session";
import { DataTable, TableRow } from "@/lib/server/models";
import { CsvImport } from "@/components/record-forms";
import { PageHead } from "@/components/ui";

export default async function TablePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!mongoose.isValidObjectId(id)) notFound();
  const { user } = await requireWorkspace();
  await connectDB();
  const table = await DataTable.findOne({ _id: id, workspaceId: user.workspaceId }).lean();
  if (!table) notFound();
  const rows = await TableRow.find({ tableId: table._id, workspaceId: user.workspaceId }).sort({ createdAt: -1 }).limit(200).lean();
  const columns = Array.from(new Set(rows.flatMap((row) => Object.keys((row.cells ?? {}) as Record<string, unknown>))));

  return (
    <div>
      <PageHead title={table.name} text={`${rows.length} rows shown. This is the in-app table, whether or not Sheets is connected.`} />
      {rows.length === 0 ? <div className="empty">No rows yet.</div> : (
        <div style={{ overflowX: "auto" }}>
          <table className="data">
            <thead><tr>{columns.map((column) => <th key={column}>{column}</th>)}</tr></thead>
            <tbody>
              {rows.map((row) => {
                const cells = (row.cells ?? {}) as Record<string, unknown>;
                return <tr key={String(row._id)}>{columns.map((column) => <td key={column}>{String(cells[column] ?? "")}</td>)}</tr>;
              })}
            </tbody>
          </table>
        </div>
      )}
      {can(user.role, "queue.write") ? <div style={{ marginTop: 16 }}><CsvImport tableId={String(table._id)} /></div> : null}
    </div>
  );
}
