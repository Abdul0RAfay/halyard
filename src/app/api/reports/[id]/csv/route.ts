import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { toCsv } from "@/lib/format";
import type { ReportData } from "@/lib/server/report";
import { requireWorkspace } from "@/lib/server/session";
import { Report } from "@/lib/server/models";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (!mongoose.isValidObjectId(id)) return new NextResponse("Not found", { status: 404 });
  const { user } = await requireWorkspace();
  const report = await Report.findOne({ _id: id, workspaceId: user.workspaceId }).lean();
  if (!report) return new NextResponse("Not found", { status: 404 });
  const data = (report.data ?? {}) as ReportData;
  const csv = toCsv(
    ["Metric", "Value"],
    [
      ["Title", report.title],
      ["Summary", report.summary],
      ["Leads created", data.leadsCreated ?? 0],
      ["Conversations opened", data.conversationsOpened ?? 0],
      ["Conversations waiting", data.conversationsWaiting ?? 0],
      ["Conversations resolved", data.conversationsResolved ?? 0],
      ["Runs succeeded", data.runsSucceeded ?? 0],
      ["Runs failed", data.runsFailed ?? 0],
      ["Runs skipped", data.runsSkipped ?? 0],
      ...Object.entries(data.leadsByStage ?? {}).map(([stage, count]) => [`Leads ${stage}`, count]),
      ...Object.entries(data.emails ?? {}).map(([category, count]) => [`Email ${category}`, count]),
    ],
  );
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="halyard-report.csv"`,
    },
  });
}
