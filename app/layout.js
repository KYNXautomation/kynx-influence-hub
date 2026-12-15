import localFont from "next/font/local";
import { RoleProvider } from "../components/RoleProvider";
import "./globals.css";
import "./glow.css";

// One family for the whole site: heavy for headings, like the KYNX logo, regular for text.
const montserrat = localFont({
  src: "../fonts/montserrat-var.woff2",
  variable: "--font-body",
  weight: "100 900",
  display: "swap",
});

export const metadata = {
  title: "Kynx Influence Hub",
  description: "Pitch a creator, clear KYNX and brand approval, then track the draft, the post, and the views it generated.",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" data-theme="light" className={montserrat.variable}>
      <body><RoleProvider>{children}</RoleProvider></body>
    </html>
  );
}
