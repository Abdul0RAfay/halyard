import Link from "next/link";

const LINKS = [
  ["Product", "/product"],
  ["Templates", "/templates"],
  ["Pricing", "/pricing"],
  ["Contact", "/contact"],
];

export function SiteFrame({ children }: { children: React.ReactNode }) {
  return (
    <>
      <header className="site-header">
        <Link href="/" className="brand">
          <Mark />
          Halyard
        </Link>
        <nav className="site-nav">
          {LINKS.map(([label, href]) => (
            <Link key={href} href={href}>{label}</Link>
          ))}
          <Link href="/login" className="btn">Sign in</Link>
        </nav>
      </header>
      <main className="site-main">{children}</main>
      <footer className="site-footer">Halyard · workflow automation for small operations teams</footer>
    </>
  );
}

export function Mark() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
      <rect width="16" height="16" fill="#1e3a5f" />
      <path d="M4 3h2v10H4zM9 3h2v4H9z" fill="#f7f6f3" />
      <path d="M9 7h5v2H9z" fill="#f7f6f3" />
    </svg>
  );
}
