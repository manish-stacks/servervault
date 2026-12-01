import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ServerVault — Infrastructure & Backup Console",
  description: "Encrypted server backups, SSH-based monitoring, web terminal, and environment management.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-bg text-slate-900 antialiased selection:bg-primary/15">
        {children}
      </body>
    </html>
  );
}
