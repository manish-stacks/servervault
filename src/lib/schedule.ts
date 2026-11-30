import { Cron } from "croner";

export function buildCron(frequency: string, time = "02:00"): string {
  const [hh, mm] = time.split(":").map((n) => parseInt(n, 10));
  const h = Number.isFinite(hh) ? hh : 2;
  const m = Number.isFinite(mm) ? mm : 0;
  switch (frequency) {
    case "hourly": return `${m} * * * *`;
    case "6h": return `${m} */6 * * *`;
    case "12h": return `${m} */12 * * *`;
    case "weekly": return `${m} ${h} * * 0`;
    case "monthly": return `${m} ${h} 1 * *`;
    case "daily":
    default:
      return `${m} ${h} * * *`;
  }
}

export function validateCron(expr: string, timezone = "UTC"): string | null {
  try {
    Intl.DateTimeFormat(undefined, { timeZone: timezone });
  } catch {
    return `Invalid timezone: ${timezone}`;
  }
  try {
    const job = new Cron(expr, { timezone });
    const n1 = job.nextRun();
    if (!n1) return "Cron expression has no upcoming runs";
    const n2 = job.nextRun(n1);
    if (n2 && n2.getTime() - n1.getTime() < 5 * 60 * 1000) {
      return "Schedule interval must be at least 5 minutes";
    }
    return null;
  } catch (e: any) {
    return e?.message || "Invalid cron expression";
  }
}

export function nextRun(expr: string, timezone = "UTC", from = new Date()): Date | null {
  try {
    return new Cron(expr, { timezone }).nextRun(from);
  } catch {
    return null;
  }
}
