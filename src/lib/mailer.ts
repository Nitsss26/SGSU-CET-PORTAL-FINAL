import "server-only";
import nodemailer from "nodemailer";
import { env } from "./env";

/** Sends an email when SMTP is configured. Returns false (and logs) when it is not. */
/** `sensitive`: the body contains a password or a personal link and is never written to the server log. */
export async function sendMail(to: string, subject: string, text: string, opts: { sensitive?: boolean; html?: string } = {}): Promise<boolean> {
  const smtp = env.smtp();
  if (!smtp) {
    console.info(`[mail] SMTP not configured — email to ${to} not sent. Subject: ${subject}${opts.sensitive ? " (body withheld: contains credentials)" : `\n${text}`}`);
    return false;
  }
  const transport = nodemailer.createTransport({
    host: smtp.host,
    port: smtp.port,
    secure: smtp.port === 465,
    auth: smtp.user ? { user: smtp.user, pass: smtp.password } : undefined,
  });
  await transport.sendMail({ from: smtp.from, to, subject, text, ...(opts.html ? { html: opts.html } : {}) });
  return true;
}
