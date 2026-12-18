import type { Metadata } from "next";

import { getServerTranslations } from "@/i18n/server";
import { pageMetadata } from "@/lib/metadata";
import { localeHref } from "@/lib/navigation";
import { LAB_PASTAS } from "@/lib/lab-pastas";
import { PortfolioArchive } from "@/_components/portfolio-archive";
import { ColophonSection } from "@/_components/colophon-section";
import { LabHashRedirect } from "@/_components/ai-exploration/lab-hash-redirect";
import { getSlides } from "./slides";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getServerTranslations(locale, "portfolio");
  return pageMetadata({
    locale,
    path: "/ai-exploration",
    title: "AI Exploration | MendeShift",
    description: t("lab_folders_intro"),
  });
}

/** Entrada da AI Exploration: uma pasta por tipo de experimento; cada pasta abre a sala só com o dela. */
export default async function AiExplorationPage({ params }: Props) {
  const { locale } = await params;
  const t = await getServerTranslations(locale, "portfolio");
  const slides = await getSlides(locale);
  const folders = LAB_PASTAS.map(({ slug, ids }) => {
    const items = ids.flatMap((id) => slides.filter((s) => s.id === id));
    return {
      slug,
      title: t(`lab_pasta_${slug}`),
      category: t(items.length === 1 ? "lab_item" : "lab_items", { count: items.length }),
      shortDesc: t(`lab_pasta_${slug}_desc`),
      tech: items.map((s) => s.title),
      previewImage: items[0].src,
      previewImageAlt: items[0].alt,
    };
  });

  return (
    <main className="app-shell min-h-screen">
      <LabHashRedirect base={localeHref("/ai-exploration", locale)} />
      <PortfolioArchive
        projects={folders}
        locale={locale}
        title="AI Exploration"
        intro={t("lab_folders_intro")}
        count={t("folder_count", { count: folders.length })}
        basePath="/ai-exploration"
        dir="lab"
      />
      <ColophonSection />
    </main>
  );
}
