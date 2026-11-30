import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ServerVault — Infrastructure & Backup Console",
  description: "Encrypted server backups, SSH-based monitoring, web terminal, and environment management.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen bg-bg text-slate-100 antialiased selection:bg-primary/30">
        {children}
      </body>
    </html>
  );
}
