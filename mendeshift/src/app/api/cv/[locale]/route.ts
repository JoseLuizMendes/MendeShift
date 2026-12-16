import { CV_FILES, getCvPdf, isCvLocale } from "@/lib/cv";

/**
 * PDF do currículo no idioma pedido. Drive só é chamado quando o cache expira.
 * /api/cv/pt redireciona para /api/cv/pt?v=<versão>: o Chrome do Android guarda o PDF
 * pela URL e ignorava no-store, então cada versão ganha uma URL própria.
 */
export async function GET(request: Request, { params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isCvLocale(locale)) return new Response("Not found", { status: 404 });

  try {
    const { pdf, stamp } = await getCvPdf(locale);
    const url = new URL(request.url);
    if (url.searchParams.get("v") !== stamp) {
      url.search = `?v=${stamp}`;
      return new Response(null, { status: 307, headers: { Location: url.toString(), "Cache-Control": "no-store" } });
    }
    return new Response(new Uint8Array(pdf), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="Jose-Luiz-Mendes-CV-${locale.toUpperCase()}-${stamp}.pdf"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error(`CV ${locale} (${CV_FILES[locale]}) unavailable:`, error);
    return new Response("CV indisponível no momento.", { status: 503 });
  }
}
