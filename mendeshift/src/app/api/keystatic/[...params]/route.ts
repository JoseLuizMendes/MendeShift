import { makeRouteHandler } from "@keystatic/next/route-handler";

import keystaticConfig, { showAdminUI } from "../../../../../keystatic.config";

const notFound = () => new Response(null, { status: 404 });

/** Sem o GitHub App configurado em produção, a API do painel não existe. */
export const { GET, POST } = showAdminUI
  ? makeRouteHandler({ config: keystaticConfig })
  : { GET: notFound, POST: notFound };
