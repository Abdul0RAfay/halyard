import { NextResponse } from "next/server";
import { publicError } from "@/lib/public-error";
import { runDueSchedules } from "@/lib/server/runner";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return NextResponse.json({ error: "CRON_SECRET is not set." }, { status: 503 });
  if (request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }
  try {
    const result = await runDueSchedules(new Date());
    return NextResponse.json(result);
  } catch (error) {
    return NextResponse.json({ error: publicError(error, "The schedule did not run.") }, { status: 500 });
  }
}
