import { CV_FILES, getCvPdf, isCvLocale } from "@/lib/cv";

/** PDF do currículo no idioma pedido. Drive só é chamado quando o cache expira. */
export async function GET(_request: Request, { params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isCvLocale(locale)) return new Response("Not found", { status: 404 });

  try {
    const pdf = await getCvPdf(locale);
    return new Response(new Uint8Array(pdf), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="Jose-Luiz-Mendes-CV-${locale.toUpperCase()}.pdf"`,
        // no-store: o celular reabria a cópia salva do PDF; o cache que importa é o do servidor.
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error(`CV ${locale} (${CV_FILES[locale]}) unavailable:`, error);
    return new Response("CV indisponível no momento.", { status: 503 });
  }
}
