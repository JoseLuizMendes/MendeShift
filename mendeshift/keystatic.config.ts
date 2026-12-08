import { collection, config, fields } from "@keystatic/core";

/**
 * Painel de edição do blog (Keystatic), em /keystatic.
 *
 * Cada post é uma pasta em content/blog/<pasta>/ com pt.mdx e en.mdx; por isso
 * há uma coleção por idioma apontando para o mesmo diretório. O build continua
 * lendo e validando os arquivos em src/lib/blog.ts (o painel só os edita).
 *
 * Armazenamento: em desenvolvimento grava no disco; em produção, commits no
 * GitHub (exige o GitHub App do Keystatic e as variáveis KEYSTATIC_*).
 * NEXT_PUBLIC_KEYSTATIC_STORAGE=github força o modo GitHub em desenvolvimento
 * (usado uma vez, para criar o GitHub App pelo próprio painel).
 */
const useGitHub =
  process.env.NODE_ENV === "production" ||
  process.env.NEXT_PUBLIC_KEYSTATIC_STORAGE === "github";

/** Painel e API só existem em desenvolvimento ou com o GitHub App configurado. */
export const showAdminUI =
  process.env.NODE_ENV !== "production" || Boolean(process.env.KEYSTATIC_GITHUB_CLIENT_ID);

function postSchema(lang: "pt" | "en") {
  const pt = lang === "pt";
  return {
    title: fields.slug({
      name: { label: pt ? "Título" : "Title" },
      slug: {
        label: pt ? "Pasta" : "Folder",
        description: pt
          ? "Nome da pasta em content/blog. Use o mesmo nos dois idiomas. Ao salvar só em PT, o rascunho EN é criado sozinho."
          : "Folder name in content/blog. Use the same one in both languages.",
      },
    }),
    slug: fields.text({
      label: pt ? "Endereço (URL)" : "URL slug",
      description: pt ? "Minúsculas e hífens. Ex.: como-evitei-reservas-sobrepostas" : "Lowercase and hyphens.",
      validation: { length: { min: 1 } },
    }),
    description: fields.text({
      label: pt ? "Resumo (uma frase)" : "Summary (one sentence)",
      multiline: true,
      validation: { length: { min: 1 } },
    }),
    date: fields.date({ label: pt ? "Data" : "Date", defaultValue: { kind: "today" }, validation: { isRequired: true } }),
    tags: fields.array(fields.text({ label: pt ? "Assunto" : "Topic" }), {
      label: pt ? "Assuntos" : "Topics",
      itemLabel: (props) => props.value,
    }),
    draft: fields.checkbox({
      label: pt ? "Rascunho (não aparece no site)" : "Draft (hidden on the site)",
      defaultValue: false,
    }),
    content: fields.mdx({
      label: pt ? "Texto" : "Body",
      options: {
        // Intertítulos h2 viram o índice da lateral; h3 para subtópicos.
        heading: [2, 3],
        // O corpo do post não tem estilo de tabela.
        table: false,
        // Imagens enviadas pelo painel vão para public/blog-media.
        image: { directory: "public/blog-media", publicPath: "/blog-media/" },
      },
    }),
  };
}

export default config({
  storage: useGitHub
    ? { kind: "github", repo: "JoseLuizMendes/MendeShift", pathPrefix: "mendeshift" }
    : { kind: "local" },
  ui: {
    brand: { name: "MendeShift" },
    navigation: { Blog: ["postsPt", "postsEn"] },
  },
  collections: {
    postsPt: collection({
      label: "Blog (PT)",
      path: "content/blog/*/pt",
      slugField: "title",
      format: { contentField: "content" },
      entryLayout: "content",
      columns: ["date"],
      schema: postSchema("pt"),
    }),
    postsEn: collection({
      label: "Blog (EN)",
      path: "content/blog/*/en",
      slugField: "title",
      format: { contentField: "content" },
      entryLayout: "content",
      columns: ["date"],
      schema: postSchema("en"),
    }),
  },
});
