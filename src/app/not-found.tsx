import Link from "next/link";
import { SiteFrame } from "@/components/site-frame";

export default function NotFound() {
  return (
    <SiteFrame>
      <h1>That page is not here</h1>
      <p className="muted">Check the address, or go back to the start.</p>
      <Link href="/">Home</Link>
    </SiteFrame>
  );
}
