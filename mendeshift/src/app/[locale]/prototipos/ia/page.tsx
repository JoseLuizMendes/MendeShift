import type { Metadata } from "next";

import { AboutSection } from "@/_components/about-section";
import { HeroSection } from "@/_components/hero-section";
import { WorkSection } from "@/_components/work-section";
import { getProjectsByLocale } from "@/lib/projects";
import { IaModeProto } from "./ia-mode";

// Protótipo: fora do índice e fora do sitemap. Some quando a variante for escolhida.
export const metadata: Metadata = { title: "Protótipo · Visão de IA", robots: { index: false, follow: false } };

type Props = { params: Promise<{ locale: string }> };

export default async function IaPrototypePage({ params }: Props) {
  const { locale } = await params;
  return (
    <>
      <main className="app-shell relative min-h-screen">
        <HeroSection />
        <WorkSection projects={getProjectsByLocale(locale)} locale={locale} />
        <AboutSection locale={locale} />
      </main>
      <IaModeProto />
    </>
  );
}
