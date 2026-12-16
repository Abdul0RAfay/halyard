import { describe, expect, it } from "vitest";
import { classifyEmail, classifySupport, extractFields, scoreLead } from "./classify";
import type { ArticleMatch, EmailRule } from "./types";

const articles: ArticleMatch[] = [
  {
    id: "survey",
    title: "Booking a site survey",
    body: "Surveys need two working days' notice.",
    keywords: ["site survey", "book a survey", "survey"],
  },
  {
    id: "invoice",
    title: "Changing the invoice contact",
    body: "Send the new billing email and the account name.",
    keywords: ["invoice contact", "billing email", "accounts payable"],
  },
];

const rules: EmailRule[] = [
  { category: "Support", priority: "normal", keywords: ["site survey", "survey", "call-out"] },
  { category: "Sales", priority: "normal", keywords: ["quote", "proposal", "fit-out"] },
  { category: "Billing", priority: "high", keywords: ["invoice", "remittance", "overdue"] },
];

describe("classify", () => {
  it("matches a help article when the words are actually there", () => {
    const result = classifySupport("Please book a site survey for Tuesday.", articles);
    expect(result.articleId).toBe("survey");
    expect(result.confidence).toBeGreaterThanOrEqual(0.6);
    expect(result.classifier).toBe("rules");
  });

  it("stays low confidence when nothing matches", () => {
    const result = classifySupport("Hello, just checking in.", articles);
    expect(result.articleId).toBeNull();
    expect(result.confidence).toBe(0);
    expect(result.intent).toBe("General question");
  });

  it("picks one email category and keeps extracted references", () => {
    const billing = classifyEmail("Invoice 4412 is overdue. Remittance has not arrived.", rules);
    expect(billing.category).toBe("Billing");
    expect(billing.priority).toBe("high");
    const sales = classifyEmail("Can you send a quote for the fit-out?", rules);
    expect(sales.category).toBe("Sales");
    const other = classifyEmail("Lunch menu for Friday is attached.", rules);
    expect(other.category).toBe("Other");
    expect(other.priority).toBe("low");
  });

  it("pulls phone numbers and invoice references out of the text", () => {
    const fields = extractFields("Call +92 21 3588 0144 about invoice 4412.");
    expect(fields.phones.some((phone) => phone.includes("3588"))).toBe(true);
    expect(fields.references.some((ref) => ref.toLowerCase().includes("invoice"))).toBe(true);
  });

  it("scores a complete work lead above a thin one", () => {
    const rich = scoreLead({
      email: "imran.bashir@northline.example",
      company: "Northline Logistics",
      phone: "+92 21 3588 0144",
      message: "We need a survey for the Korangi warehouse, about 40 desks, and a retainer afterwards if the programme works.",
      source: "lead-form",
    });
    const thin = scoreLead({ email: "ada@gmail.com", message: "Hi" });
    expect(rich).toBeGreaterThan(thin);
    expect(rich).toBeLessThanOrEqual(100);
  });
});
