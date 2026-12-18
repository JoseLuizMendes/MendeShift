import type { Metadata } from "next";
import { getServerTranslations } from "@/i18n/server";
import { pageMetadata } from "@/lib/metadata";
import { getProjectsByLocale } from "@/lib/projects";
import { PortfolioArchive } from "@/_components/portfolio-archive";
import { ColophonSection } from "@/_components/colophon-section";
import { WorkViews } from "@/_components/work-views";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getServerTranslations(locale, "portfolio");
  const meta = await getServerTranslations(locale, "meta");
  return pageMetadata({
    locale,
    path: "/projetos",
    title: meta("projects_title"),
    description: t("archive_intro"),
  });
}

export default async function ProjectsPage({ params }: Props) {
  const { locale } = await params;
  const [t, work] = await Promise.all([getServerTranslations(locale, "portfolio"), getServerTranslations(locale, "work")]);
  const projects = getProjectsByLocale(locale).map(({ slug, title, category, shortDesc, tech, previewImage, previewImageAlt }) => ({
    slug, title, category, shortDesc, tech, previewImage, previewImageAlt,
  }));

  return (
    <main id="projects-top" className="app-shell min-h-screen">
      {/* Cases só pelo túnel (decisão do Zeca, 2026-12-18); o arquivo em pastas é a reserva sem WebGL. */}
      <WorkViews
        locale={locale}
        projects={projects.flatMap(({ slug, title, category, previewImage }) => (previewImage ? [{ slug, title, category, previewImage }] : []))}
        hint={work("tunnel_hint")}
        heading={{ as: "h1", text: t("archive_title") }}
      >
        <PortfolioArchive
          projects={projects}
          locale={locale}
          title={t("archive_title")}
          intro={t("archive_intro")}
          count={t("folder_count", { count: projects.length })}
        />
      </WorkViews>
      <ColophonSection />
    </main>
  );
}
