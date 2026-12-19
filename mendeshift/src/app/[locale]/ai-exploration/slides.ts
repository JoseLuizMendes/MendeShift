import { getServerTranslations } from "@/i18n/server";
import { localeHref } from "@/lib/navigation";
import { labStudies } from "@/lib/lab-studies";
import type { Slide } from "@/_components/ai-exploration/sala";

/** Todos os slides da AI Exploration; as pastas (lib/lab-pastas) escolhem quais entram em cada sala. */
export async function getSlides(locale: string): Promise<Slide[]> {
  const t = await getServerTranslations(locale, "portfolio");
  const lang = locale === "pt" ? "pt" : "en";
  const cityLabels = {
    sector: t("lab_city_sector"), time: t("lab_city_time"), fps: "FPS",
    sim: t("lab_city_sim"), vehicles: t("lab_city_vehicles"), people: t("lab_city_people"),
    landmarks: t("lab_city_landmarks"), aerial: t("lab_city_aerial"), day: t("lab_city_day"), simulated: t("lab_city_simulated"),
    intro: t("lab_city_intro"), buildings: t("lab_city_buildings"), roads: t("lab_city_roads"), heat: t("lab_city_heat"), low: t("lab_city_low"),
  };

  // Proporções medidas nos arquivos em 2026-12-05: lab e agendamento 6536×4357, hero 6774×3387, estúdio 7752×4327.
  // As 5 imagens geradas + os 3 estudos WebGL, um por tela (molde: nicolaromei.com/ai-exploration).
  return [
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
      cidade: { src: "/cidade/cariacica-campo-grande.bin", local: "cariacica", labels: { ...cityLabels, aria: t("lab_city_alt") } } },
    { id: "vitoria", title: t("lab_city_vitoria"), alt: t("lab_city_vitoria_alt"), src: "/portfolio/lab/vitoria.webp", ratio: 16 / 9,
      cidade: { src: "/cidade/vitoria-orla.bin", local: "vitoria", labels: { ...cityLabels, aria: t("lab_city_vitoria_alt") } } },
  ];
}
