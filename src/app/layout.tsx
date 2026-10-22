import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Stockwise | Inventario inteligente",
  description: "Gestiona tu inventario, registra movimientos y anticipa quiebres de stock.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es" className="h-full antialiased">
      <body className="min-h-full">{children}</body>
    </html>
  );
}
