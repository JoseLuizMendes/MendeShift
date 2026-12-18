import type { Metadata } from "next";
import { Michroma } from "next/font/google";

import { getServerTranslations } from "@/i18n/server";
import { pageMetadata } from "@/lib/metadata";
import { localeHref } from "@/lib/navigation";
import { labStudies } from "@/lib/lab-studies";
import { Sala, type Slide } from "@/_components/ai-exploration/sala";

// Fonte dos títulos da sala (escolha do Zeca, 2026-12-05; DNA). Carregada só nesta rota.
const michroma = Michroma({ weight: "400", subsets: ["latin"], variable: "--font-sala", display: "swap" });

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getServerTranslations(locale, "portfolio");
  return pageMetadata({
    locale,
    path: "/ai-exploration",
    title: "AI Exploration | MendeShift",
    description: t("lab_intro"),
  });
}

export default async function AiExplorationPage({ params }: Props) {
  const { locale } = await params;
  const t = await getServerTranslations(locale, "portfolio");
  const lang = locale === "pt" ? "pt" : "en";

  // Proporções medidas nos arquivos em 2026-12-05: lab e agendamento 6536×4357, hero 6774×3387, estúdio 7752×4327.
  // As 5 imagens geradas + os 3 estudos WebGL, um por tela (molde: nicolaromei.com/ai-exploration).
  const slides: Slide[] = [
    ...labStudies.map(({ id, prompt, ...copy }) => ({
      id, prompt, title: copy[lang].title, alt: copy[lang].alt, src: `/portfolio/lab/${id}.webp`, ratio: 6536 / 4357,
    })),
    { id: "graphite", title: t("hero_study"), alt: "", src: "/portfolio/hero.webp", ratio: 6774 / 3387, shader: { position: 0.72 },
      link: { href: localeHref("/#hero", locale), label: t("lab_open_home") } },
    { id: "signal", title: t("project_study"), alt: "", src: "/portfolio/agendamento-api.webp", ratio: 6536 / 4357, shader: {} },
    { id: "wardrobe", title: t("lab_wardrobe"), alt: "", src: "/portfolio/studio-developer.webp", ratio: 7752 / 4327,
      shader: { position: 0.76, wardrobeSrc: "/portfolio/studio-founder.webp" },
      link: { href: localeHref("/#about", locale), label: t("lab_open_studio") } },
    // Pôster = último quadro do passeio da cena, capturado em 2560×1440.
    { id: "cariacica", title: t("lab_city"), alt: t("lab_city_alt"), src: "/portfolio/lab/cariacica.webp", ratio: 16 / 9,
      cidade: { src: "/cidade/cariacica-campo-grande.bin", labels: {
        sector: t("lab_city_sector"), time: t("lab_city_time"), fps: "FPS",
        sim: t("lab_city_sim"), vehicles: t("lab_city_vehicles"), people: t("lab_city_people"),
        landmarks: t("lab_city_landmarks"), aerial: t("lab_city_aerial"), day: t("lab_city_day"), simulated: t("lab_city_simulated"),
        intro: t("lab_city_intro"), buildings: t("lab_city_buildings"), roads: t("lab_city_roads"), heat: t("lab_city_heat"), low: t("lab_city_low"),
        aria: t("lab_city_alt") } } },
  ];

  return (
    <main>
      <h1 className="sr-only">AI Exploration</h1>
      <Sala
        className={michroma.variable}
        slides={slides}
        labels={{
          intro: t("lab_intro"),
          copy: t("lab_copy_prompt"),
          copied: t("lab_prompt_copied"),
          back: lang === "pt" ? "← Início" : "← Home",
          backHref: localeHref("/", locale),
          cases: lang === "pt" ? "Cases" : "Work",
          casesHref: localeHref("/projetos", locale),
          prev: t("lab_previous_image"),
          next: t("lab_next_image"),
          kicker: "R&D / ./lab",
          city: t("lab_city_nav"),
        }}
      />
    </main>
  );
}
