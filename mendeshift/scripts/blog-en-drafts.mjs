/**
 * Cria o rascunho em inglês de todo post que só existe em português.
 *
 * Para cada pasta em content/blog com pt.mdx e sem en.mdx, grava en.mdx com o
 * mesmo cabeçalho e o mesmo texto, marcado como rascunho (draft: true). O post
 * aparece em "Blog (EN)" no painel para ser traduzido; enquanto for rascunho,
 * não vai ao ar e a página em inglês segue mostrando o texto em português.
 *
 * Roda no GitHub Actions (.github/workflows/blog-en-drafts.yml) e localmente:
 *   node scripts/blog-en-drafts.mjs
 */
import fs from "node:fs";
import path from "node:path";
import matter from "gray-matter";

const CONTENT_DIR = path.join(process.cwd(), "content", "blog");

export function enDraftFrom(ptRaw) {
  const { data, content } = matter(ptRaw);
  const date =
    data.date instanceof Date ? data.date.toISOString().slice(0, 10) : data.date;
  return matter.stringify(content, { ...data, date, draft: true });
}

function main() {
  if (!fs.existsSync(CONTENT_DIR)) return;
  const created = [];
  for (const entry of fs.readdirSync(CONTENT_DIR, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const pt = path.join(CONTENT_DIR, entry.name, "pt.mdx");
    const en = path.join(CONTENT_DIR, entry.name, "en.mdx");
    if (!fs.existsSync(pt) || fs.existsSync(en)) continue;
    fs.writeFileSync(en, enDraftFrom(fs.readFileSync(pt, "utf8")));
    created.push(entry.name);
  }
  console.log(
    created.length
      ? `Rascunho EN criado: ${created.join(", ")}`
      : "Nenhum post sem versão em inglês.",
  );
}

if (import.meta.url === `file://${process.argv[1]}`) main();
