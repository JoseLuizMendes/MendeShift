import { describe, expect, it } from "vitest";

import { CHAT_SYSTEM_PROMPT } from "./chat-prompt";
import { MAX_HISTORY_MESSAGES, MAX_OUTPUT_TOKENS } from "./rate-limit";

// Orçamento de tokens do assistente: cada pergunta reenvia persona + histórico.
describe("orçamento de tokens do chat", () => {
  it("persona curta (≤ 2.400 caracteres, ~700 tokens)", () => {
    expect(CHAT_SYSTEM_PROMPT.length).toBeLessThanOrEqual(2400);
  });

  it("histórico limitado às últimas 4 mensagens", () => {
    expect(MAX_HISTORY_MESSAGES).toBe(4);
  });

  it("resposta limitada a 400 tokens", () => {
    expect(MAX_OUTPUT_TOKENS).toBe(400);
  });

  it("persona mantém o bloco de lead e os contatos", () => {
    expect(CHAT_SYSTEM_PROMPT).toContain("[[LEAD]]");
    expect(CHAT_SYSTEM_PROMPT).toContain("[[/LEAD]]");
    expect(CHAT_SYSTEM_PROMPT).toContain("https://wa.me/5527996300333");
    expect(CHAT_SYSTEM_PROMPT).toContain("/contato");
  });
});
