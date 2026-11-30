import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = { title: "Debonnair Clothing | AI Styling Studio", description: "Personalised tailoring and coordinated outfit previews." };
export default function RootLayout({ children }: { children: React.ReactNode }) { return <html lang="en"><body>{children}</body></html>; }
