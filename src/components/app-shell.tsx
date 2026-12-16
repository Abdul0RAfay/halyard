"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOutAction } from "@/lib/server/actions/auth";
import type { AppUser, WorkspaceContext } from "@/lib/server/session";
import { Mark } from "@/components/site-frame";

const LINKS = [
  ["/app", "Overview"],
  ["/app/workflows", "Workflows"],
  ["/app/runs", "Runs"],
  ["/app/support", "Support"],
  ["/app/leads", "Leads"],
  ["/app/email", "Email"],
  ["/app/reports", "Reports"],
  ["/app/tasks", "Tasks"],
  ["/app/tables", "Tables"],
  ["/app/outbox", "Outbox"],
  ["/app/connections", "Connections"],
  ["/app/settings", "Settings"],
];

export function AppShell({
  user,
  workspace,
  children,
}: {
  user: AppUser;
  workspace: WorkspaceContext;
  children: React.ReactNode;
}) {
  const path = usePathname();
  return (
    <div className="app-frame">
      <nav className="app-nav" aria-label="Workspace">
        <Link href="/app" className="brand" style={{ margin: "4px 8px 12px" }}>
          <Mark />
          Halyard
        </Link>
        {LINKS.map(([href, label]) => {
          const current = href === "/app" ? path === "/app" : path === href || path.startsWith(`${href}/`);
          return (
            <Link key={href} href={href} aria-current={current ? "page" : undefined}>{label}</Link>
          );
        })}
      </nav>
      <div className="app-main">
        <div className="app-top">
          <div>
            <strong>{workspace.name}</strong>
            <span className="muted small"> · {user.name} · {user.role}</span>
          </div>
          <form action={signOutAction}>
            <button className="btn-quiet" type="submit">Sign out</button>
          </form>
        </div>
        <div className="app-content">{children}</div>
      </div>
    </div>
  );
}
