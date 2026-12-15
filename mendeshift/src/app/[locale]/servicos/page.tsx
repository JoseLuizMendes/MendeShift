import type { Metadata } from "next";

import { getServerTranslations, loadMessages } from "@/i18n/server";
import { pageMetadata } from "@/lib/metadata";

import { AddonCard, type AddonDetail } from "@/_components/addon-card";
import { ColophonSection } from "@/_components/colophon-section";
import { FaqSection, type FaqItem } from "@/_components/faq-section";
import { ProcessSection } from "@/_components/process-section";
import { ServiceCard, type ServiceDetail } from "@/_components/service-card";
import { Button } from "@/_components/ui/button";
import { Container } from "@/_components/ui/container";
import { Eyebrow, SectionLead } from "@/_components/ui/section";

/** Slug do serviço → valor do campo "serviço" do briefing (lead-options). */
const briefingService: Record<string, string> = {
  "sites-e-landing-pages": "site",
  "sistemas-web": "sistema",
  ecommerce: "ecommerce",
  "design-e-branding": "design",
};

type Props = {
  params: Promise<{ locale: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getServerTranslations(locale, "meta");
  return pageMetadata({
    locale,
    path: "/servicos",
    title: t("services_title"),
    description: t("services_desc"),
  });
}

type ServicesPageMessages = {
  eyebrow: string;
  title: string;
  lead: string;
  back: string;
  cta_briefing: string;
  deliverables_label: string;
  timeline_label: string;
  price_label: string;
  faq_title: string;
  addon: AddonDetail;
  items: ServiceDetail[];
};

export default async function ServicesPage({ params }: Props) {
  const { locale } = await params;
  const messages = await loadMessages(locale);
  const t = messages.services_page as ServicesPageMessages;
  const faqItems = (messages.faq as { items: FaqItem[] }).items;
  const portfolio = await getServerTranslations(locale, "portfolio");

  const faqJsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqItems.map((item) => ({
      "@type": "Question",
      name: item.q,
      acceptedAnswer: { "@type": "Answer", text: item.a },
    })),
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }}
      />
      <div className="noise-overlay" aria-hidden="true" />
      <main className="app-shell relative min-h-screen">
        <section className="border-b border-border/20 sm:pt-12 md:pt-8">
          <Container className="md:px-30">
            <div className="flex flex-col gap-6 py-8 sm:gap-8 sm:py-12 md:flex-row md:items-end md:justify-between md:py-16">
              <div className="max-w-3xl">
                <Eyebrow>{t.eyebrow}</Eyebrow>
                <h1 className="portfolio-display mt-4">{t.title}</h1>
                <SectionLead>{t.lead}</SectionLead>
              </div>

              <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row sm:flex-wrap">
                <Button href="/contato" className="min-h-11 w-full justify-center sm:w-auto">
                  {t.cta_briefing}
                </Button>
              </div>
            </div>
            <nav aria-label={portfolio("service_compare")} className="mb-8 grid grid-cols-2 gap-px border border-border/60 bg-border/60 xl:grid-cols-4">
              {t.items.map((service) => (
                <a key={service.slug} href={`#${service.slug}`} className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-2 gap-y-1 bg-background p-3 transition-colors interaction-motion hover:bg-card focus-visible:bg-card active:bg-card sm:p-4">
                  <strong className="text-xs sm:text-sm">{service.title}</strong>
                  <span aria-hidden="true" className="text-xs text-accent sm:text-sm">↓</span>
                  <span className="col-span-2 self-end text-xs text-muted-foreground sm:text-sm">{service.timeline}</span>
                </a>
              ))}
            </nav>
          </Container>
        </section>

        <section className="py-8 sm:py-14 md:py-20">
          <Container className="md:px-30">
            <div className="space-y-5 sm:space-y-8 md:space-y-12">
              {t.items.map((service) => (
                <ServiceCard
                  key={service.slug}
                  service={service}
                  labels={{
                    deliverables: t.deliverables_label,
                    timeline: t.timeline_label,
                    price: t.price_label,
                    cta: t.cta_briefing,
                    ctaHref: briefingService[service.slug]
                      ? `/contato?servico=${briefingService[service.slug]}`
                      : "/contato",
                  }}
                />
              ))}
              <AddonCard
                addon={t.addon}
                labels={{ deliverables: t.deliverables_label, cta: t.cta_briefing }}
              />
            </div>
          </Container>
        </section>

        <ProcessSection locale={locale} />

        <section className="pb-16 md:pb-24">
          <Container className="md:px-30">
            <FaqSection title={t.faq_title} items={faqItems} />
          </Container>
        </section>

        <ColophonSection />
      </main>
    </>
  );
}
