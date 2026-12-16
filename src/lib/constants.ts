export const LEAD_STAGES = ["New", "Contacted", "Qualified", "Won", "Lost"] as const;
export type LeadStage = (typeof LEAD_STAGES)[number];

export const CONVERSATION_STATUSES = ["Open", "Waiting", "Resolved"] as const;
export type ConversationStatus = (typeof CONVERSATION_STATUSES)[number];

export const EMAIL_CATEGORIES = ["Sales", "Support", "Billing", "Other"] as const;
export type EmailCategory = (typeof EMAIL_CATEGORIES)[number];

export const ROLES = ["owner", "operator", "viewer"] as const;

export const DEMO_PASSWORD = "Demo#2026";

export const DEMO_WEBHOOK_SECRET = "hl_live_demo_marlow_7f3a";

export const DEMO_ACCOUNTS = [
  { name: "Helen Marlow", role: "Owner", email: "owner@marlowfinch.demo", workspace: "Marlow & Finch" },
  { name: "Sami Qureshi", role: "Operator", email: "operator@marlowfinch.demo", workspace: "Marlow & Finch" },
  { name: "Ruth Ellison", role: "Viewer", email: "viewer@marlowfinch.demo", workspace: "Marlow & Finch" },
  { name: "Adeel Rahman", role: "Owner", email: "owner@cedarhome.demo", workspace: "Cedar Home Services" },
] as const;
