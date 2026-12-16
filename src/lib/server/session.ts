import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { connectDB } from "@/lib/db";
import { can, type Action, type Role } from "@/lib/permissions";
import { Workspace } from "@/lib/server/models";

export type AppUser = {
  id: string;
  name: string;
  email: string;
  role: Role;
  workspaceId: string;
};

export type WorkspaceContext = {
  id: string;
  name: string;
  slug: string;
  timezone: string;
  plan: string;
};

export async function requireUser(): Promise<AppUser> {
  const session = await auth();
  const user = session?.user;
  if (!user?.id || !user.workspaceId || !user.role) redirect("/login");
  return {
    id: user.id,
    name: user.name ?? "",
    email: user.email ?? "",
    role: user.role,
    workspaceId: user.workspaceId,
  };
}

export async function requireWorkspace(): Promise<{ user: AppUser; workspace: WorkspaceContext }> {
  const user = await requireUser();
  await connectDB();
  const workspace = await Workspace.findById(user.workspaceId).lean();
  if (!workspace) redirect("/login");
  return {
    user,
    workspace: {
      id: String(workspace._id),
      name: workspace.name,
      slug: workspace.slug,
      timezone: workspace.timezone,
      plan: workspace.plan,
    },
  };
}

export function denied(role: Role, action: Action): boolean {
  return !can(role, action);
}
