import type { ArticleMatch, ClassifyResult, EmailRule } from "./types";

export function extractFields(text: string): { phones: string[]; references: string[] } {
  const phones = text.match(/\+\d{1,3}(?:[\s-]\d{2,4}){2,4}|\b0\d{2,4}[\s-]\d{3,4}[\s-]\d{3,4}\b/g) ?? [];
  const references = text.match(/\b(?:INV|PO|invoice|ref)[#\s:-]*\d{3,}\b/gi) ?? [];
  return {
    phones: unique(phones).slice(0, 3),
    references: unique(references.map((item) => item.replace(/\s+/g, " ").trim())).slice(0, 3),
  };
}

function unique(values: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const value of values) {
    const key = value.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(value.trim());
  }
  return result;
}

function matchedKeywords(text: string, keywords: string[]): string[] {
  const haystack = text.toLowerCase();
  return keywords.filter((keyword) => keyword.trim() !== "" && haystack.includes(keyword.toLowerCase()));
}

export function classifySupport(text: string, articles: ArticleMatch[]): ClassifyResult {
  let best: { article: ArticleMatch; matched: string[] } | null = null;
  for (const article of articles) {
    const matched = matchedKeywords(text, article.keywords);
    if (matched.length === 0) continue;
    if (!best || matched.length > best.matched.length) {
      best = { article, matched };
    }
  }

  if (!best) {
    return {
      category: "Support",
      intent: "General question",
      priority: "high",
      confidence: 0,
      matchedKeywords: [],
      articleId: null,
      articleTitle: null,
      extracted: extractFields(text),
      classifier: "rules",
      note: "No help article matched",
    };
  }

  const confidence = best.article.keywords.length === 0 ? 0 : best.matched.length / best.article.keywords.length;
  return {
    category: "Support",
    intent: best.article.title,
    priority: confidence >= 0.6 ? "normal" : "high",
    confidence: round(confidence),
    matchedKeywords: best.matched,
    articleId: best.article.id,
    articleTitle: best.article.title,
    extracted: extractFields(text),
    classifier: "rules",
    note: `Matched “${best.article.title}”`,
  };
}

export function classifyEmail(text: string, rules: EmailRule[]): ClassifyResult {
  let best: { rule: EmailRule; matched: string[]; score: number } | null = null;
  for (const rule of rules) {
    const matched = matchedKeywords(text, rule.keywords);
    if (matched.length === 0) continue;
    const score = rule.keywords.length === 0 ? 0 : matched.length / rule.keywords.length;
    if (!best || score > best.score || (score === best.score && priorityRank(rule.priority) > priorityRank(best.rule.priority))) {
      best = { rule, matched, score };
    }
  }

  const extracted = extractFields(text);
  if (!best) {
    return {
      category: "Other",
      intent: "Other",
      priority: "low",
      confidence: 0,
      matchedKeywords: [],
      articleId: null,
      articleTitle: null,
      extracted,
      classifier: "rules",
      note: "No keyword rule matched. Filed as other.",
    };
  }

  return {
    category: best.rule.category,
    intent: best.rule.category,
    priority: best.rule.priority,
    confidence: round(best.score),
    matchedKeywords: best.matched,
    articleId: null,
    articleTitle: null,
    extracted,
    classifier: "rules",
    note: `${best.rule.category}, ${best.rule.priority} priority`,
  };
}

function priorityRank(priority: EmailRule["priority"]): number {
  if (priority === "high") return 3;
  if (priority === "normal") return 2;
  return 1;
}

function round(value: number): number {
  return Math.round(value * 1000) / 1000;
}

export function scoreLead(input: { email?: string; company?: string; phone?: string; message?: string; source?: string }): number {
  let score = 20;
  if ((input.company ?? "").trim()) score += 15;
  if ((input.phone ?? "").trim()) score += 10;
  const message = input.message ?? "";
  if (message.length > 80) score += 15;
  if (message.length > 240) score += 10;
  const domain = (input.email ?? "").split("@")[1]?.toLowerCase() ?? "";
  const free = new Set(["gmail.com", "yahoo.com", "outlook.com", "hotmail.com", "icloud.com"]);
  if (domain && !free.has(domain)) score += 15;
  if ((input.source ?? "").toLowerCase() === "referral") score += 10;
  if (/\b(budget|retainer|timeline|floors|desks|survey)\b/i.test(message)) score += 10;
  return Math.min(100, score);
}
