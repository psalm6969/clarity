import type { ReactNode } from "react";
import "./globals.css";
import "./interaction-polish.css";

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ru">
      <body className="clarity">{children}</body>
    </html>
  );
}
