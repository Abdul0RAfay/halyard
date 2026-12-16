import Link from "next/link";
import { cn, titleCase } from "@/lib/format";

export function PageHead({ title, text, children }: { title: string; text?: string; children?: React.ReactNode }) {
  return (
    <div className="page-head">
      <div>
        <h1>{title}</h1>
        {text ? <p className="muted">{text}</p> : null}
      </div>
      {children ? <div className="actions">{children}</div> : null}
    </div>
  );
}

export function Pill({ value }: { value: string }) {
  return <span className={cn("pill", `pill-${value}`)}>{titleCase(value)}</span>;
}

export function Empty({ title, text, href, action }: { title: string; text: string; href?: string; action?: string }) {
  return (
    <div className="empty">
      <strong style={{ color: "var(--color-ink)" }}>{title}</strong>
      <p style={{ margin: "4px 0 0" }}>{text}</p>
      {href && action ? <p style={{ margin: "10px 0 0" }}><Link className="btn" href={href}>{action}</Link></p> : null}
    </div>
  );
}

export function Banner({ kind, children }: { kind?: "ok" | "bad"; children: React.ReactNode }) {
  return <div className={cn("banner", kind === "bad" && "banner-bad", kind === "ok" && "banner-ok")}>{children}</div>;
}

export function Field({ label, name, error, children }: { label: string; name: string; error?: string; children: React.ReactNode }) {
  return (
    <label className="field" htmlFor={name}>
      <span>{label}</span>
      {children}
      {error ? <span className="err">{error}</span> : null}
    </label>
  );
}
