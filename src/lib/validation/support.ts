import { z } from "zod";
import { REVIEW_DECISIONS, SUPPORT_ISSUE_TYPES, SUPPORT_STATUSES } from "@/models/Support";

export const ticketSchema = z.object({
  issueType: z.enum(SUPPORT_ISSUE_TYPES),
  kind: z.enum(["support", "review", "reattempt"]).optional(),
  description: z.string().trim().min(10, "Please describe the issue (at least 10 characters).").max(3000),
  supportingInfo: z.string().trim().max(1000).optional(),
  contact: z
    .object({
      name: z.string().trim().min(2, "Enter your name.").max(120),
      email: z.string().trim().email("Enter a valid email address.").max(200),
      mobile: z.string().trim().max(15).optional(),
      applicationNumber: z.string().trim().max(30).optional(),
    })
    .optional(),
});

export const messageSchema = z.object({ message: z.string().trim().min(1, "Write a message.").max(4000) });

export const adminReplySchema = z.object({
  message: z.string().trim().max(4000).default(""),
  internal: z.boolean().optional(),
  status: z.enum(SUPPORT_STATUSES).optional(),
});

export const decisionSchema = z.object({ decision: z.enum(REVIEW_DECISIONS), remarks: z.string().trim().max(2000).optional() });

export const supportSettingsSchema = z.object({
  supportContactName: z.string().trim().max(120).default(""),
  officialPhoneNumber: z.string().trim().max(30).regex(/^[+0-9 ()-]*$/, "Use digits, spaces and + ( ) - only.").default(""),
  officialEmail: z.union([z.literal(""), z.string().trim().email("Enter a valid email address.")]).default(""),
  workingHours: z.string().trim().max(120).default(""),
  phoneSupportEnabled: z.boolean().default(false),
  emailSupportEnabled: z.boolean().default(false),
});
