// Break-glass for a locked-out owner: npm run reset-2fa -- user@example.com
import mongoose from "mongoose";
import { User } from "@/models";
(async () => {
  const email = process.argv[2]; if (!email || !process.env.MONGODB_URI) throw new Error("Usage: npm run reset-2fa -- <email> (needs MONGODB_URI)");
  await mongoose.connect(process.env.MONGODB_URI);
  const r = await User.updateOne({ email: email.toLowerCase() }, { "twoFactor.enabled": false, $unset: { "twoFactor.secret": 1, "twoFactor.pending": 1 }, $inc: { sessionVersion: 1 } });
  console.log(r.matchedCount ? "2FA disabled and sessions revoked." : "User not found."); await mongoose.disconnect();
})().catch((e) => { console.error(e.message); process.exit(1); });
