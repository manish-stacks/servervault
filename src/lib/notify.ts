import nodemailer from "nodemailer";
import { Notification, Organization, User } from "@/models";
import { db } from "./db";

const g = globalThis as { _mailer?: nodemailer.Transporter | null };

function getMailer() {
  if (g._mailer !== undefined) return g._mailer;
  const url = process.env.SMTP_URL;
  g._mailer = url ? nodemailer.createTransport(url) : null;
  return g._mailer;
}

export async function notify(
  orgId: any,
  msg: { level: "info" | "success" | "warn" | "error"; title: string; body: string }
) {
  await db();
  await Notification.create({ org: orgId, level: msg.level, title: msg.title, body: msg.body });

  const mailer = getMailer();
  if (!mailer) return;
  if ((msg.level === "info" || msg.level === "success") && process.env.NOTIFY_SUCCESS_EMAIL !== "true") return;

  try {
    const org: any = await Organization.findById(orgId).lean();
    if (!org) return;
    const adminIds = org.members
      .filter((m: any) => m.role === "owner" || m.role === "admin")
      .map((m: any) => m.user);
    const users: any[] = await User.find({ _id: { $in: adminIds } }).select("email").lean();
    const to = users.map((u) => u.email).filter(Boolean);
    if (!to.length) return;
    await mailer.sendMail({
      from: process.env.MAIL_FROM || "ServerVault <alerts@example.com>",
      to: to.join(", "),
      subject: `[ServerVault] ${msg.title}`,
      text: msg.body,
    });
  } catch {
    // Email delivery errors should not break pipelines
  }
}
