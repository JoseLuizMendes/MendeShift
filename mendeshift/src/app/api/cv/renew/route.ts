import { CV_FILES, scheduleCheck, watchCv, type CvLocale } from "@/lib/cv";

/**
 * Schedule diário `cv-renew` (vercel.json). O canal do Drive para arquivos dura no máximo
 * 1 dia e não se renova sozinho. Abre um canal novo para cada CV (o antigo
 * expira sozinho; a sobreposição só gera avisos duplicados, descartados pelo
 * dedupe) e agenda uma checagem imediata, que recupera uma edição perdida
 * caso o schedule tenha atrasado e deixado um intervalo sem canal.
 *
 * Envs: CRON_SECRET (a Vercel envia no Authorization), CV_WEBHOOK_TOKEN.
 */
export async function GET(request: Request) {
  if (request.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}` || !process.env.CRON_SECRET) {
    return new Response(null, { status: 401 });
  }
  const token = process.env.CV_WEBHOOK_TOKEN;
  if (!token) return new Response("CV_WEBHOOK_TOKEN is not configured", { status: 500 });

  const locales = Object.keys(CV_FILES) as CvLocale[];
  await Promise.all(locales.map((locale) => watchCv(locale, token)));
  await Promise.all(locales.map((locale) => scheduleCheck(locale, 0)));
  return Response.json({ renewed: locales });
}
