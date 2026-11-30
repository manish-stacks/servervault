import { randomBytes } from "crypto";
process.env.MASTER_KEY ||= randomBytes(32).toString("base64");
process.env.JWT_SECRET ||= "test-secret";
