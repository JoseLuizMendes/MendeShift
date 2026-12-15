import { timingSafeEqual } from "node:crypto";
import { Resend } from "resend";

import { CV_FILES, isCvLocale, QUIET_MS, scheduleCheck, type CvLocale } from "@/lib/cv";

/**
 * Recebe os avisos do Drive (files.watch). O Docs salva sozinho enquanto se
 * digita, então chegam dezenas por edição: a primeira agenda uma checagem e as
 * outras são descartadas pelo dedupe do QStash (janela de 10 min). Nenhum
 * acesso ao Redis aqui.
 *
 * Env: CV_WEBHOOK_TOKEN (segredo do canal, o mesmo passado em files.watch).
 */

function validToken(received: string | null): boolean {
  const expected = process.env.CV_WEBHOOK_TOKEN;
  if (!expected || !received) return false;
  const a = Buffer.from(received);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function POST(request: Request) {
  const h = request.headers;
  if (!validToken(h.get("x-goog-channel-token"))) return new Response(null, { status: 401 });

  // ID do canal: cv-<locale>-<timestamp>, criado em /api/cv/renew.
  const locale = h.get("x-goog-channel-id")?.split("-")[1];
  if (!isCvLocale(locale)) return new Response(null, { status: 204 });

  const state = h.get("x-goog-resource-state");
  const changed = h.get("x-goog-changed") ?? "";

  if (state === "trash" || state === "remove") {
    await alertTrashed(locale);
  } else if (state === "update" && changed.includes("content")) {
    await scheduleCheck(locale, QUIET_MS / 1000, `cv-check-${locale}`);
  }
  // "sync" (abertura do canal) e mudanças de metadados não fazem nada.
  return new Response(null, { status: 204 });
}

/** O portfólio observa um ID fixo: arquivo na lixeira quebra a integração. */
async function alertTrashed(locale: CvLocale) {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) return console.error(`CV ${locale} trashed and RESEND_API_KEY is missing`);
  const { error } = await new Resend(apiKey).emails.send({
    from: process.env.LEAD_FROM_EMAIL ?? "MendeShift <onboarding@resend.dev>",
    to: process.env.LEAD_TO_EMAIL ?? "josemendess004@gmail.com",
    subject: `[CV] curriculo_jose_luiz_${locale} foi para a lixeira`,
    text: [
      `O arquivo ${CV_FILES[locale]} foi movido para a lixeira ou perdeu o acesso.`,
      "O portfólio continua servindo a última versão em cache, mas não recebe mais atualizações.",
      "Restaure o arquivo na lixeira do Drive (regra G14 do Life_Mode: editar, nunca recriar).",
    ].join("\n"),
  });
  if (error) console.error("Resend error:", error);
}
