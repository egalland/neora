import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = {
  title: "Atlas · Mes sites et données",
  description: "Annuaire personnel et gestion de données.",
  icons: { icon: "/favicon.svg" },
  robots: { index: false, follow: false },
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr">
      <body>{children}</body>
    </html>
  );
}
