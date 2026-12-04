import Image from "next/image";
import Link from "next/link";
import { getServerTranslations } from "@/i18n/server";
import { localeHref } from "@/lib/navigation";
import type { Project } from "@/lib/projects";
import { PortfolioArchive } from "./portfolio-archive";
import { WorkViews } from "./work-views";

export async function WorkSection({
  projects,
  locale,
}: {
  projects: Omit<Project, "pt">[];
  locale: string;
}) {
  const [work, portfolio] = await Promise.all([
    getServerTranslations(locale, "work"),
    getServerTranslations(locale, "portfolio"),
  ]);
  const featured = projects.find((project) => project.slug === "wedding-platform");

  return (
    <section id="work" className="border-t border-border/30">
      {featured?.previewImage && (
        <div className="portfolio-frame pt-10 md:pt-16">
          <Link href={localeHref(`/projetos/${featured.slug}`, locale)} className="featured-case group">
            <div className="featured-case-copy">
              <p className="portfolio-mono text-accent">{portfolio("featured_case")}</p>
              <h2 className="portfolio-display">{featured.title}</h2>
              <p className="portfolio-lead">{featured.shortDesc}</p>
              <span className="portfolio-text-link">{portfolio("view_case")} ↗</span>
            </div>
            <Image
              src={featured.previewImage}
              alt={featured.previewImageAlt ?? ""}
              width={6536}
              height={4357}
              sizes="(max-width: 760px) 100vw, 62vw"
              quality={90}
            />
          </Link>
        </div>
      )}
      <WorkViews
        locale={locale}
        projects={projects.flatMap(({ slug, title, category, previewImage }) =>
          previewImage ? [{ slug, title, category, previewImage }] : [],
        )}
        labels={{
          group: work("views_label"),
          list: work("view_list"),
          tunnel: work("view_tunnel"),
          hint: work("tunnel_hint"),
          viewCase: portfolio("view_case"),
        }}
      >
      <PortfolioArchive
        projects={projects.map(({ slug, title, category, shortDesc, tech, previewImage, previewImageAlt }) => ({
          slug, title, category, shortDesc, tech, previewImage, previewImageAlt,
        }))}
        locale={locale}
        title={work("title")}
        intro={portfolio("archive_intro")}
        count={portfolio("folder_count", { count: projects.length })}
        archiveLink={work("explore")}
      />
      </WorkViews>
    </section>
  );
}
