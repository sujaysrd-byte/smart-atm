import "@fontsource-variable/anek-latin/standard.css";
import "lenis/dist/lenis.css";
import "./globals.css";
import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Smart ATM: exact cash, fewest notes",
  description: "An ATM that pays any amount with the fewest notes in stock and sends the cash van by the cheapest road. Try it live.",
};
export const viewport: Viewport = { themeColor: "#cfc6f2" };

export default function Layout({ children }: { children: ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
