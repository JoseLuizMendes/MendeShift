import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Painel do blog | MendeShift",
  robots: { index: false, follow: false },
};

export default function KeystaticLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body>
        {children}
      </body>
    </html>
  );
}
