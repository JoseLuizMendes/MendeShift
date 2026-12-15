import { notFound } from "next/navigation";

import { showAdminUI } from "../../../../keystatic.config";
import KeystaticApp from "../keystatic";

/** Painel do blog. Desligado (404) em produção enquanto o GitHub App não estiver configurado. */
export default function KeystaticPage() {
  if (!showAdminUI) notFound();
  return <KeystaticApp />;
}
