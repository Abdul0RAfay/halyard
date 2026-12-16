"use client";

import { useActionState, useState } from "react";
import type { ActionResult } from "@/lib/server/action-result";
import { submitContact, submitLeadForm, submitSupportForm } from "@/lib/server/actions/public";

type Kind = "lead" | "support" | "contact";

export function PublicForm({ kind, slug }: { kind: Kind; slug?: string }) {
  const [submissionId] = useState(() => crypto.randomUUID());
  const action = kind === "support"
    ? submitSupportForm.bind(null, slug ?? "")
    : kind === "lead"
      ? submitLeadForm.bind(null, slug ?? "")
      : submitContact;
  const [state, formAction, pending] = useActionState(action, undefined as ActionResult | undefined);

  return (
    <form action={formAction} className="panel pad" style={{ maxWidth: 520 }}>
      <input type="hidden" name="submissionId" value={submissionId} />
      <label className="field">
        <span>Name</span>
        <input name="name" required />
        {state?.ok === false && state.fieldErrors?.name ? <span className="err">{state.fieldErrors.name}</span> : null}
      </label>
      <label className="field">
        <span>Email</span>
        <input name="email" type="email" required />
        {state?.ok === false && state.fieldErrors?.email ? <span className="err">{state.fieldErrors.email}</span> : null}
      </label>
      {kind !== "support" ? (
        <>
          <label className="field"><span>Company</span><input name="company" /></label>
          <label className="field"><span>Phone</span><input name="phone" /></label>
        </>
      ) : null}
      <label className="field">
        <span>{kind === "support" ? "What do you need?" : "What is the work?"}</span>
        <textarea name="message" required />
        {state?.ok === false && state.fieldErrors?.message ? <span className="err">{state.fieldErrors.message}</span> : null}
      </label>
      {state?.ok === false ? <p className="banner banner-bad">{state.error}</p> : null}
      {state?.ok === true ? <p className="banner banner-ok">{state.message}</p> : null}
      <button className="btn-primary" type="submit" disabled={pending}>{pending ? "Sending…" : "Send"}</button>
    </form>
  );
}
