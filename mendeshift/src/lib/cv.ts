import { getVercelOidcToken } from "@vercel/oidc";
import { Client } from "@upstash/qstash";
import { unstable_cache } from "next/cache";

import { SITE_URL } from "@/lib/metadata";

/**
 * Currículo servido a partir do Google Docs, atualizado por evento.
 *
 * Fluxo: edição no Docs → Drive avisa o webhook (files.watch) → QStash agenda
 * uma checagem → depois de QUIET_MS sem edição, a versão é registrada no Redis
 * e o cache do PDF expira. O próximo download exporta o PDF uma vez e o cache
 * serve todos os seguintes.
 *
 * Autenticação sem chave: a Vercel emite um token OIDC, o STS do Google troca
 * por um token federado e a service account é representada só com leitura no
 * Drive (Workload Identity Federation). Nenhum segredo do Google fica no projeto.
 *
 * Os IDs abaixo não são segredos: só a service account com leitura acessa.
 */

export const CV_FILES = {
  pt: "11eycM3cA2Xh8AJLdVaQDOKMHhHYd8e43W2nJPLgMslA",
  en: "1yOZ47-DSLonhAghr_QeLcQWiVchOKZzE0i27jDxC298",
} as const;

export type CvLocale = keyof typeof CV_FILES;

export function isCvLocale(value: unknown): value is CvLocale {
  return typeof value === "string" && Object.hasOwn(CV_FILES, value);
}

/** Tempo sem edição que conta como "saiu do arquivo". */
export const QUIET_MS = 10 * 60 * 1000;

const GCP = {
  projectNumber: "363096737217",
  pool: "vercel",
  provider: "vercel",
  serviceAccount: "mendeshift-drive@gen-lang-client-0233818118.iam.gserviceaccount.com",
};

const DRIVE = "https://www.googleapis.com/drive/v3";

export const cvTag = (locale: CvLocale) => `cv-${locale}`;
export const cvRedisKey = (locale: CvLocale) => `cv:${locale}`;
export const cvUrl = (path: string) => `${SITE_URL}/api/cv/${path}`;

// --- Auth ---------------------------------------------------------------

async function driveToken(): Promise<string> {
  const sts = await fetch("https://sts.googleapis.com/v1/token", {
    method: "POST",
    // RFC 8693 (token exchange), o mesmo formato que a google-auth-library envia.
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:token-exchange",
      audience: `//iam.googleapis.com/projects/${GCP.projectNumber}/locations/global/workloadIdentityPools/${GCP.pool}/providers/${GCP.provider}`,
      scope: "https://www.googleapis.com/auth/cloud-platform",
      requested_token_type: "urn:ietf:params:oauth:token-type:access_token",
      subject_token: await getVercelOidcToken(),
      subject_token_type: "urn:ietf:params:oauth:token-type:jwt",
    }),
  });
  if (!sts.ok) throw new Error(`STS ${sts.status}: ${await sts.text()}`);
  const { access_token: federated } = (await sts.json()) as { access_token: string };

  const sa = await fetch(
    `https://iamcredentials.googleapis.com/v1/projects/-/serviceAccounts/${GCP.serviceAccount}:generateAccessToken`,
    {
      method: "POST",
      headers: { Authorization: `Bearer ${federated}`, "Content-Type": "application/json" },
      body: JSON.stringify({ scope: ["https://www.googleapis.com/auth/drive.readonly"], lifetime: "600s" }),
    },
  );
  if (!sa.ok) throw new Error(`IAM ${sa.status}: ${await sa.text()}`);
  return ((await sa.json()) as { accessToken: string }).accessToken;
}

async function drive(path: string, init?: RequestInit): Promise<Response> {
  const res = await fetch(`${DRIVE}${path}`, {
    ...init,
    headers: { ...init?.headers, Authorization: `Bearer ${await driveToken()}` },
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Drive ${res.status} ${path}: ${await res.text()}`);
  return res;
}

// --- Drive --------------------------------------------------------------

export async function cvModifiedTime(locale: CvLocale): Promise<string> {
  const res = await drive(`/files/${CV_FILES[locale]}?fields=modifiedTime`);
  return ((await res.json()) as { modifiedTime: string }).modifiedTime;
}

/** Abre um canal de aviso de 1 dia (máximo do Drive para arquivos). */
export async function watchCv(locale: CvLocale, token: string): Promise<void> {
  await drive(`/files/${CV_FILES[locale]}/watch`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      id: `cv-${locale}-${Date.now()}`,
      type: "web_hook",
      address: cvUrl("webhook"),
      token,
      expiration: Date.now() + 24 * 60 * 60 * 1000,
    }),
  });
}

// Base64 porque o Data Cache guarda JSON. Persiste entre deploys; só expira
// por revalidateTag(cvTag(locale)), chamado quando uma versão nova é registrada.
// version vai no nome do arquivo: o Android baixa o PDF e reabria o arquivo antigo de mesmo nome.
const cachedPdf = Object.fromEntries(
  (Object.keys(CV_FILES) as CvLocale[]).map((locale) => [
    locale,
    unstable_cache(
      async () => {
        const version = await cvModifiedTime(locale);
        const res = await drive(`/files/${CV_FILES[locale]}/export?mimeType=application/pdf`);
        return { pdf: Buffer.from(await res.arrayBuffer()).toString("base64"), version };
      },
      ["cv-pdf-v2", locale],
      { tags: [cvTag(locale)] },
    ),
  ]),
) as Record<CvLocale, () => Promise<{ pdf: string; version: string }>>;

export async function getCvPdf(locale: CvLocale): Promise<{ pdf: Buffer; filename: string }> {
  const { pdf, version } = await cachedPdf[locale]();
  return { pdf: Buffer.from(pdf, "base64"), filename: cvFilename(locale, version) };
}

/** Jose-Luiz-Mendes-CV-PT-20261216-1432.pdf (UTC), um nome por versão. */
export function cvFilename(locale: CvLocale, modifiedTime: string): string {
  const stamp = modifiedTime.slice(0, 16).replace(/[-:]/g, "").replace("T", "-");
  return `Jose-Luiz-Mendes-CV-${locale.toUpperCase()}-${stamp}.pdf`;
}

// --- Checagem -----------------------------------------------------------

export function qstash() {
  return new Client({ token: process.env.QSTASH_TOKEN!, baseUrl: process.env.QSTASH_URL });
}

/** Agenda uma checagem. Sem dedupe, a cadeia de reagendamento nunca é descartada. */
export function scheduleCheck(locale: CvLocale, delaySeconds: number, deduplicationId?: string) {
  return qstash().publishJSON({ url: cvUrl("check"), body: { locale }, delay: delaySeconds, deduplicationId });
}

/** Segundos até completar QUIET_MS sem edição; 0 = já saiu do arquivo. */
export function secondsUntilQuiet(modifiedTime: string, now: number): number {
  const idle = now - Date.parse(modifiedTime);
  return idle >= QUIET_MS ? 0 : Math.ceil((QUIET_MS - idle) / 1000);
}

export type CvVersions = { current: string; previous: string | null };

/** Nova dupla atual/anterior, ou null se a versão já está registrada. */
export function rotateVersions(stored: CvVersions | null, modifiedTime: string): CvVersions | null {
  if (stored?.current === modifiedTime) return null;
  return { current: modifiedTime, previous: stored?.current ?? null };
}
