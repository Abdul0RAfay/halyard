"use client";

import { useActionState, useRef } from "react";
import { DEMO_ACCOUNTS, DEMO_PASSWORD } from "@/lib/constants";
import { signInAction } from "@/lib/server/actions/auth";

export function LoginForm() {
  const [state, action, pending] = useActionState(signInAction, {});
  const formRef = useRef<HTMLFormElement>(null);

  function fill(email: string) {
    const form = formRef.current;
    if (!form) return;
    const emailInput = form.elements.namedItem("email");
    const passwordInput = form.elements.namedItem("password");
    if (emailInput instanceof HTMLInputElement) emailInput.value = email;
    if (passwordInput instanceof HTMLInputElement) passwordInput.value = DEMO_PASSWORD;
  }

  return (
    <form ref={formRef} action={action} className="panel pad" style={{ maxWidth: 420 }}>
      <label className="field">
        <span>Email</span>
        <input id="email" name="email" type="email" autoComplete="username" required />
      </label>
      <label className="field">
        <span>Password</span>
        <input id="password" name="password" type="password" autoComplete="current-password" required />
      </label>
      {state.error ? <p className="banner banner-bad">{state.error}</p> : null}
      <button className="btn-primary" type="submit" disabled={pending}>{pending ? "Signing in…" : "Sign in"}</button>
      <div style={{ marginTop: 16 }}>
        <p className="small muted">Sample accounts, password {DEMO_PASSWORD}</p>
        <div className="stack">
          {DEMO_ACCOUNTS.map((account) => (
            <button key={account.email} className="btn" type="button" onClick={() => fill(account.email)} style={{ justifyContent: "space-between" }}>
              <span>{account.name}</span>
              <span className="small muted">{account.role} · {account.workspace}</span>
            </button>
          ))}
        </div>
      </div>
    </form>
  );
}
