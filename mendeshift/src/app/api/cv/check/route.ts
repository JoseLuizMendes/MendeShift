import { Receiver } from "@upstash/qstash";
import { revalidateTag } from "next/cache";

import {
  cvModifiedTime,
  cvRedisKey,
  cvTag,
  cvUrl,
  isCvLocale,
  rotateVersions,
  scheduleCheck,
  secondsUntilQuiet,
  type CvVersions,
} from "@/lib/cv";
import { redis } from "@/lib/rate-limit";

/**
 * Checagem agendada pelo QStash. Ainda editando: reagenda para o fim da janela
 * de inatividade. Saiu do arquivo: registra atual/anterior no Redis (1 GET e,
 * se mudou, 1 SET) e expira o cache do PDF.
 *
 * Envs: QSTASH_CURRENT_SIGNING_KEY e QSTASH_NEXT_SIGNING_KEY (assinatura).
 */
export async function POST(request: Request) {
  // Receiver criado aqui, não no módulo: sem as envs o build não pode quebrar.
  const body = await request.text();
  const valid = await new Receiver({
    currentSigningKey: process.env.QSTASH_CURRENT_SIGNING_KEY!,
    nextSigningKey: process.env.QSTASH_NEXT_SIGNING_KEY!,
  })
    .verify({ signature: request.headers.get("upstash-signature") ?? "", body, url: cvUrl("check") })
    .catch(() => false);
  if (!valid) return new Response(null, { status: 401 });

  const { locale } = JSON.parse(body) as { locale?: unknown };
  if (!isCvLocale(locale)) return new Response(null, { status: 400 });

  const modifiedTime = await cvModifiedTime(locale);
  const wait = secondsUntilQuiet(modifiedTime, Date.now());
  if (wait > 0) {
    await scheduleCheck(locale, wait);
    return Response.json({ status: "editing", recheckIn: wait });
  }

  if (!redis) throw new Error("Upstash Redis is not configured");
  const next = rotateVersions(await redis.get<CvVersions>(cvRedisKey(locale)), modifiedTime);
  if (!next) return Response.json({ status: "unchanged" });

  await redis.set(cvRedisKey(locale), next);
  revalidateTag(cvTag(locale), { expire: 0 });
  return Response.json({ status: "updated", ...next });
}

