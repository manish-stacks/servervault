import { NextRequest, NextResponse } from "next/server";
import { jwtVerify } from "jose";
import { csrfOk } from "@/lib/csrf";
export async function middleware(req: NextRequest) {
  const p = req.nextUrl.pathname, api = p.startsWith("/api");
  if (api && !csrfOk(req)) return NextResponse.json({ error: "CSRF check failed" }, { status: 403 });
  if (p.startsWith("/api/auth") || p === "/api/health") return;
  const t = req.cookies.get("sv_session")?.value; let ok = false;
  if (t) try { await jwtVerify(t, new TextEncoder().encode(process.env.JWT_SECRET)); ok = true; } catch {}
  if (!ok) return api ? NextResponse.json({ error: "Unauthorized" }, { status: 401 }) : NextResponse.redirect(new URL("/login", req.url));
}
// The file routes are excluded so large uploads are not buffered by middleware; they run csrfOk() and auth() themselves.
export const config = { matcher: ["/dashboard/:path*", "/api/((?!servers/[^/]+/files).*)"] };
