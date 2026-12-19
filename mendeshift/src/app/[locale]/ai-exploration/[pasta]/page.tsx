import type { Metadata } from "next";
import { Michroma } from "next/font/google";
import { notFound } from "next/navigation";

import { getServerTranslations } from "@/i18n/server";
import { pageMetadata } from "@/lib/metadata";
import { localeHref } from "@/lib/navigation";
import { LAB_PASTAS } from "@/lib/lab-pastas";
import { Sala } from "@/_components/ai-exploration/sala";
import { getSlides } from "../slides";

// Fonte dos títulos da sala (escolha do Zeca, 2026-12-05; DNA). Carregada só nas salas.
const michroma = Michroma({ weight: "400", subsets: ["latin"], variable: "--font-sala", display: "swap" });

type Props = { params: Promise<{ locale: string; pasta: string }> };

export const dynamicParams = false;
export function generateStaticParams() {
  return LAB_PASTAS.map(({ slug }) => ({ pasta: slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, pasta } = await params;
  const t = await getServerTranslations(locale, "portfolio");
  return pageMetadata({
    locale,
    path: `/ai-exploration/${pasta}`,
    title: `${t(`lab_pasta_${pasta}`)} | AI Exploration | MendeShift`,
    description: t(`lab_pasta_${pasta}_desc`),
  });
}

export default async function AiExplorationPastaPage({ params }: Props) {
  const { locale, pasta } = await params;
  const folder = LAB_PASTAS.find((p) => p.slug === pasta);
  if (!folder) notFound();
  const t = await getServerTranslations(locale, "portfolio");
  const all = await getSlides(locale);
  const slides = folder.ids.flatMap((id) => all.filter((s) => s.id === id));

  return (
    <main>
      <h1 className="sr-only">{t(`lab_pasta_${pasta}`)} · AI Exploration</h1>
      <Sala
        className={michroma.variable}
        slides={slides}
        labels={{
          intro: t(`lab_pasta_${pasta}_desc`),
          copy: t("lab_copy_prompt"),
          copied: t("lab_prompt_copied"),
          back: t("lab_back_folders"),
          backHref: localeHref("/ai-exploration", locale),
          cases: t("lab_cases"),
          casesHref: localeHref("/projetos", locale),
          prev: t("lab_previous_image"),
          next: t("lab_next_image"),
          kicker: `R&D / ./lab/${pasta}`,
          // Atalho para a cidade em toda sala, menos na própria pasta dela.
          city: pasta === "projetos-3d" ? undefined : { label: t("lab_city_nav"), href: localeHref("/ai-exploration/projetos-3d", locale) },
        }}
      />
    </main>
  );
}
