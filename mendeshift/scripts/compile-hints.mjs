// Pós-build: marca os chunks de abertura (React + Next, iguais em toda página) com a
// dica de compilação do V8 (`//# allFunctionsCalledOnLoad`, Chrome 136+). O Chrome passa a
// compilar esses arquivos fora da thread principal enquanto baixa, em vez de compilar
// função por função na hora de rodar. Isso tirava ~70 ms de bloqueio no celular
// (Lighthouse). Outros navegadores ignoram o comentário.
// O V8 pede uso moderado: só os `rootMainFiles` dos manifestos, nunca chunks sob demanda.
// Doc: https://v8.dev/blog/explicit-compile-hints
import { readFileSync, writeFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

export const HINT = "//# allFunctionsCalledOnLoad\n";

function manifests(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...manifests(p));
    else if (name === "build-manifest.json") out.push(p);
  }
  return out;
}

export function addCompileHints(nextDir) {
  const app = join(nextDir, "server", "app");
  const files = new Set();
  for (const m of existsSync(app) ? manifests(app) : []) {
    for (const f of JSON.parse(readFileSync(m, "utf8")).rootMainFiles ?? []) files.add(f);
  }
  const marked = [];
  for (const f of files) {
    const p = join(nextDir, f);
    if (!f.endsWith(".js") || !existsSync(p)) continue;
    const src = readFileSync(p, "utf8");
    if (src.startsWith(HINT)) continue;
    writeFileSync(p, HINT + src);
    marked.push(f);
  }
  return marked;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const marked = addCompileHints(join(process.cwd(), ".next"));
  console.log(`compile-hints: ${marked.length} chunk(s) marcados`);
}
