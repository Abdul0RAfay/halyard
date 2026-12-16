import type { NextAuthConfig } from "next-auth";
import type { Role } from "@/lib/permissions";

export function authSecret(): string | undefined {
  if (process.env.AUTH_SECRET) return process.env.AUTH_SECRET;
  if (process.env.NEXT_PHASE === "phase-production-build" || process.env.npm_lifecycle_event === "build") {
    return "halyard-build-placeholder";
  }
  return undefined;
}

export const authConfig = {
  trustHost: true,
  secret: authSecret(),
  session: { strategy: "jwt", maxAge: 60 * 60 * 24 * 14 },
  pages: { signIn: "/login" },
  providers: [],
  callbacks: {
    authorized({ auth, request }) {
      if (request.nextUrl.pathname.startsWith("/app")) return Boolean(auth?.user);
      return true;
    },
    jwt({ token, user }) {
      if (user) {
        token.uid = user.id ?? "";
        token.role = user.role;
        token.workspaceId = user.workspaceId ?? "";
      }
      return token;
    },
    session({ session, token }) {
      if (session.user) {
        session.user.id = typeof token.uid === "string" ? token.uid : "";
        session.user.role = (token.role ?? "viewer") as Role;
        session.user.workspaceId = typeof token.workspaceId === "string" ? token.workspaceId : "";
      }
      return session;
    },
  },
} satisfies NextAuthConfig;
