import { z } from "zod";

export type FieldErrors = Record<string, string>;

export function fieldErrors(error: z.ZodError): FieldErrors {
  const errors: FieldErrors = {};
  for (const issue of error.issues) {
    const key = issue.path[0];
    if (typeof key === "string" && !errors[key]) errors[key] = issue.message;
  }
  return errors;
}

const required = (label: string) => z.string().trim().min(1, `Enter ${label}`);

export const loginSchema = z.object({
  email: z.string().trim().min(1, "Enter an email").email("Enter a valid email"),
  password: z.string().min(1, "Enter a password"),
});

export const leadFormSchema = z.object({
  name: required("a name").max(120),
  email: z.string().trim().min(1, "Enter an email").email("Enter a valid email"),
  company: z.string().trim().max(160).optional().default(""),
  phone: z.string().trim().max(40).optional().default(""),
  message: required("a note about the work").max(5000),
  source: z.string().trim().max(40).optional().default("lead-form"),
  submissionId: z.string().trim().min(8, "Submit the form again.").max(80),
});

export const supportFormSchema = z.object({
  name: required("a name").max(120),
  email: z.string().trim().min(1, "Enter an email").email("Enter a valid email"),
  message: required("what you need").max(5000),
  submissionId: z.string().trim().min(8, "Submit the form again.").max(80),
});

export const contactSchema = leadFormSchema.extend({
  source: z.string().optional().default("contact"),
});

export const incomingEmailSchema = z.object({
  from: z.string().trim().min(1, "Enter a from address").email("Enter a valid email"),
  subject: required("a subject").max(180),
  body: required("the message").max(20000),
  submissionId: z.string().trim().min(8).max(80),
});

export const noteSchema = z.object({
  note: required("a note").max(2000),
});

export const replySchema = z.object({
  body: required("a reply").max(5000),
});

export const inviteSchema = z.object({
  name: required("a name").max(120),
  email: z.string().trim().min(1, "Enter an email").email("Enter a valid email"),
  role: z.enum(["owner", "operator", "viewer"]),
});

export const articleSchema = z.object({
  title: required("a title").max(160),
  keywords: required("a few keywords").max(400),
  body: required("the article").max(8000),
});

export const workspaceSchema = z.object({
  name: required("a workspace name").max(120),
  timezone: required("a timezone").max(80),
});
