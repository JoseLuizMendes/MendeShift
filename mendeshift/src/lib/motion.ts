/**
 * Preferência de movimento reduzido (acessibilidade / aparelhos fracos).
 *
 * O CSS já cobre as animações declarativas via @media em globals.css;
 * este helper cobre o que roda em JS (GSAP, Lenis, intervals de flip).
 * Componentes devem checar no início do efeito e pular a animação,
 * deixando o conteúdo no estado final estático.
 */
export function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

/**
 * Adia a montagem de uma animação de scroll até o elemento chegar perto da tela
 * (uma altura de tela antes). Criar todos os ScrollTriggers logo após a hidratação
 * somava tarefas longas no celular (tempo de bloqueio no Lighthouse).
 * Devolve a limpeza para usar como retorno do useEffect.
 */
export function whenNear(el: Element, setup: () => (() => void) | void): () => void {
  let cleanup: (() => void) | void;
  const io = new IntersectionObserver((entries) => {
    if (!entries.some((e) => e.isIntersecting)) return;
    io.disconnect();
    cleanup = setup();
  }, { rootMargin: "100% 0px" });
  io.observe(el);
  return () => {
    io.disconnect();
    cleanup?.();
  };
}

/**
 * Roda `setup` depois do load, quando o navegador fica ocioso. Para trabalho de
 * abertura que não aparece no primeiro quadro: tira o custo da hidratação.
 */
export function afterLoadIdle(setup: () => (() => void) | void): () => void {
  let cleanup: (() => void) | void;
  let cancelled = false;
  let idleId = 0;
  const run = () => {
    if (cancelled) return;
    const go = () => {
      if (!cancelled) cleanup = setup();
    };
    if ("requestIdleCallback" in window) idleId = requestIdleCallback(go, { timeout: 2000 });
    else idleId = globalThis.setTimeout(go, 200) as unknown as number;
  };
  if (document.readyState === "complete") run();
  else window.addEventListener("load", run, { once: true });
  return () => {
    cancelled = true;
    window.removeEventListener("load", run);
    if ("cancelIdleCallback" in window) cancelIdleCallback(idleId);
    else clearTimeout(idleId);
    cleanup?.();
  };
}
