import "./globals.css";
import type { Metadata, Viewport } from "next";

export const metadata: Metadata = {
  title: "Amigo secreto",
  description: "Sorteo de amigo secreto por correo",
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#8f1d21" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es">
      <body>
        <div className="wrap">{children}</div>
      </body>
    </html>
  );
}
