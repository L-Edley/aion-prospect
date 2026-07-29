import { perguntarAion as _perguntarAion } from "./client.js";
export type { AionContext, AionResponse } from "./client.js";

export const perguntarAion = _perguntarAion;

export async function aionQuery(prompt?: unknown) {
  const msg = typeof prompt === "string" ? prompt : JSON.stringify(prompt);
  const reply = await _perguntarAion(msg, {});
  return { message: reply };
}
