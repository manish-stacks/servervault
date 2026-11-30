// Usage: OLD_MASTER_KEY=<current> NEW_MASTER_KEY=<new> npm run rotate-key   (stop web/worker first; back up MongoDB first)
import mongoose from "mongoose";
import { rewrapKey } from "@/lib/crypto";
import { Credential, BackupJob, User } from "@/models";
const o = process.env.OLD_MASTER_KEY, n = process.env.NEW_MASTER_KEY;
(async () => {
  if (!o || !n || !process.env.MONGODB_URI) throw new Error("Set MONGODB_URI, OLD_MASTER_KEY and NEW_MASTER_KEY");
  await mongoose.connect(process.env.MONGODB_URI); let c = 0;
  for (const x of await Credential.find()) { const r = rewrapKey(x as any, o, n); x.set({ wrappedKey: r.wrappedKey }); await x.save(); c++; }
  for (const x of (await BackupJob.find({ "keyEnc.wrappedKey": { $exists: true } }).select("+keyEnc.wrappedKey +keyEnc.data")) as any[]) { x.keyEnc = rewrapKey(x.keyEnc, o, n); await x.save(); c++; }
  for (const x of (await User.find({ $or: [{ "twoFactor.secret.wrappedKey": { $exists: true } }, { "twoFactor.pending.wrappedKey": { $exists: true } }] })) as any[]) {
    if (x.twoFactor.secret?.wrappedKey) x.twoFactor.secret = rewrapKey(x.twoFactor.secret, o, n); if (x.twoFactor.pending?.wrappedKey) x.twoFactor.pending = rewrapKey(x.twoFactor.pending, o, n); await x.save(); c++;
  }
  console.log(`Re-wrapped ${c} records. Now set MASTER_KEY to the new key and restart.`); await mongoose.disconnect();
})().catch((e) => { console.error(e.message); process.exit(1); });
