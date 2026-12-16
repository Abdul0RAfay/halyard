import mongoose from "mongoose";
import { Conversation, EmailMessage, Lead, Run } from "@/lib/server/models";
import { formatDay } from "@/lib/format";

export type ReportData = {
  leadsCreated: number;
  leadsByStage: Record<string, number>;
  conversationsOpened: number;
  conversationsWaiting: number;
  conversationsResolved: number;
  emails: Record<string, number>;
  runsSucceeded: number;
  runsFailed: number;
  runsSkipped: number;
};

export async function buildWeeklyReport(workspaceId: string, now: Date, timeZone: string) {
  const end = now;
  const start = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const workspace = new mongoose.Types.ObjectId(workspaceId);
  const created = { workspaceId: workspace, createdAt: { $gte: start, $lte: end } };
  const [leadDocs, conversationDocs, emailDocs, runDocs, stageRows] = await Promise.all([
    Lead.find(created).select("stage").lean(),
    Conversation.find(created).select("status").lean(),
    EmailMessage.find(created).select("category").lean(),
    Run.find({ workspaceId: workspace, isTest: false, startedAt: { $gte: start, $lte: end } }).select("status").lean(),
    Lead.aggregate<{ _id: string; n: number }>([
      { $match: { workspaceId: workspace } },
      { $group: { _id: "$stage", n: { $sum: 1 } } },
    ]),
  ]);

  const emails: Record<string, number> = {};
  for (const email of emailDocs) emails[email.category] = (emails[email.category] ?? 0) + 1;
  const leadsByStage: Record<string, number> = {};
  for (const row of stageRows) leadsByStage[row._id || "New"] = row.n;

  const data: ReportData = {
    leadsCreated: leadDocs.length,
    leadsByStage,
    conversationsOpened: conversationDocs.length,
    conversationsWaiting: conversationDocs.filter((item) => item.status === "Waiting").length,
    conversationsResolved: conversationDocs.filter((item) => item.status === "Resolved").length,
    emails,
    runsSucceeded: runDocs.filter((item) => item.status === "succeeded").length,
    runsFailed: runDocs.filter((item) => item.status === "failed").length,
    runsSkipped: runDocs.filter((item) => item.status === "skipped").length,
  };

  const title = `Week of ${formatDay(start, timeZone)}`;
  const emailBits = Object.entries(data.emails)
    .map(([category, count]) => `${count} ${category.toLowerCase()}`)
    .join(", ");
  const summary = [
    `${data.leadsCreated} new ${data.leadsCreated === 1 ? "lead" : "leads"}.`,
    `${data.conversationsOpened} conversations opened, ${data.conversationsWaiting} of them still waiting, ${data.conversationsResolved} resolved.`,
    `${emailDocs.length} emails processed${emailBits ? ` (${emailBits})` : ""}.`,
    `${data.runsSucceeded} runs succeeded, ${data.runsFailed} failed, ${data.runsSkipped} skipped.`,
  ].join(" ");

  return { title, summary, data, periodStart: start, periodEnd: end };
}
