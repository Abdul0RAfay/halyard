import { AppShell } from "@/components/app-shell";
import { requireWorkspace } from "@/lib/server/session";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { user, workspace } = await requireWorkspace();
  return <AppShell user={user} workspace={workspace}>{children}</AppShell>;
}
