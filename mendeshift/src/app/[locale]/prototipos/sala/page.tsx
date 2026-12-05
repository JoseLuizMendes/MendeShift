import type { Metadata } from "next";

import { getServerTranslations } from "@/i18n/server";
import { labStudies } from "@/lib/lab-studies";
import { localeHref } from "@/lib/navigation";
import { SalaProto, type Slide } from "./sala";

// Protótipo: fora do índice. Some quando a variante for escolhida.
export const metadata: Metadata = { title: "Protótipo · AI Exploration", robots: { index: false, follow: false } };

type Props = { params: Promise<{ locale: string }> };

export default async function SalaPrototypePage({ params }: Props) {
  const { locale } = await params;
  const t = await getServerTranslations(locale, "portfolio");
  const lang = locale === "pt" ? "pt" : "en";

  // As 5 imagens geradas + os 3 estudos WebGL como slides (decisão do Zeca, 2026-12-05).
  const slides: Slide[] = [
    ...labStudies.map(({ id, prompt, ...copy }) => ({
      id, prompt, title: copy[lang].title, alt: copy[lang].alt, src: `/portfolio/lab/${id}.webp`,
    })),
    { id: "graphite", title: t("hero_study"), alt: "", src: "/portfolio/hero.webp", shader: { position: 0.72 },
      link: { href: localeHref("/#hero", locale), label: t("lab_open_home") } },
    { id: "signal", title: t("project_study"), alt: "", src: "/portfolio/agendamento-api.webp", shader: {} },
    { id: "wardrobe", title: t("lab_wardrobe"), alt: "", src: "/portfolio/studio-developer.webp",
      shader: { wardrobeSrc: "/portfolio/studio-founder.webp" },
      link: { href: localeHref("/#about", locale), label: t("lab_open_studio") } },
  ];

  return (
    <SalaProto
      slides={slides}
      labels={{
        intro: t("lab_intro"),
        copy: t("lab_copy_prompt"),
        copied: t("lab_prompt_copied"),
        back: "← Início",
        cases: "Cases",
        prev: t("lab_previous_image"),
        next: t("lab_next_image"),
        kicker: "R&D / ./lab",
      }}
    />
  );
}
