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
