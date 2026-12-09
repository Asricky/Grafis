import type { Metadata } from "next";
import "@fontsource/inter/400.css";
import "@fontsource/inter/500.css";
import "@fontsource/inter/600.css";
import "@fontsource/inter/700.css";
import "./globals.css";
import "./eskalasi.css";
import "./eskalasi-workspace.css";
import "./eskalasi-accessibility.css";
export const metadata: Metadata = {
  title: {
    default: "GRAFIS · From Request to Creation",
    template: "%s · GRAFIS",
  },
  description: "GenBI Request and Flow Information System",
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="id">
      <body>{children}</body>
    </html>
  );
}
