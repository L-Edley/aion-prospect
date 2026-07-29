import { spawn } from "node:child_process";
import { createHash } from "node:crypto";

const MAX_RETRIES = 2;

function envMode(): string {
  return (process.env.AION_MODE || "api").toLowerCase();
}
function envApiUrl(): string {
  return process.env.AION_API_URL || "http://localhost:3000/api/chat";
}
function envApiKey(): string {
  return process.env.AION_API_KEY || "";
}
function envCmd(): string {
  return process.env.AION_COMMAND || "node";
}
function envArgs(): string[] {
  return (process.env.AION_ARGS || "").split(" ").filter(Boolean);
}
function envTimeout(): number {
  return Number(process.env.AION_TIMEOUT) || 30_000;
}

export type AionContext = Record<string, unknown>;

export interface AionResponse {
  reply: string;
  usage?: { promptTokens?: number; completionTokens?: number };
}

function categorizarErro(err: unknown, apiUrl: string, timeoutMs: number): string {
  const msg = err instanceof Error ? err.message : String(err)
  const lower = msg.toLowerCase()

  if (msg.includes("ECONNREFUSED")) {
    return `Não foi possível conectar ao motor Aion em ${apiUrl}. Verifique se ele está em execução.`
  }
  if (lower.includes("timeout") || lower.includes("timed out") || lower.includes("abort")) {
    return `O motor Aion em ${apiUrl} não respondeu em ${timeoutMs / 1000}s. Verifique se ele está funcionando.`
  }
  if (lower.includes("dns") || lower.includes("enotfound") || lower.includes("eai_again")) {
    return `Não foi possível resolver o endereço do motor Aion: ${apiUrl}. Verifique a URL no .env.`
  }
  if (lower.includes("500") || lower.includes("502") || lower.includes("503")) {
    return `O motor Aion retornou erro interno (${msg.slice(0, 60)}). Tente novamente.`
  }
  return msg
}

async function viaHttp(
  prompt: string,
  _contexto: AionContext,
  tentativa: number,
): Promise<string> {
  const apiUrl = envApiUrl()
  const apiKey = envApiKey()
  const timeoutMs = envTimeout()
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const body = JSON.stringify({ prompt })
    console.log(`[aion] HTTP POST ${apiUrl} (tentativa ${tentativa}/${MAX_RETRIES})`)

    const res = await fetch(apiUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
      },
      body,
      signal: controller.signal,
    });

    console.log(`[aion] HTTP ${res.status} ${res.statusText}`)

    if (!res.ok) {
      const bodyText = await res.text().catch(() => "");
      throw new Error(`Aion API respondeu ${res.status}: ${bodyText.slice(0, 300)}`);
    }

    const data = (await res.json()) as AionResponse;
    return data.reply;
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      throw new Error(`Timeout após ${timeoutMs / 1000}s — ${apiUrl} não respondeu`);
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

async function viaSubprocess(prompt: string, contexto: AionContext): Promise<string> {
  const cmd = envCmd()
  const args = envArgs()
  const timeoutMs = envTimeout()

  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, {
      stdio: ["pipe", "pipe", "pipe"],
      timeout: timeoutMs,
    });

    const chunks: Buffer[] = [];
    const errorChunks: Buffer[] = [];

    child.stdout.on("data", (chunk: Buffer) => chunks.push(chunk));
    child.stderr.on("data", (chunk: Buffer) => errorChunks.push(chunk));

    const killTimer = setTimeout(() => {
      child.kill();
      reject(new Error(`subprocess Aion excedeu o tempo limite (${timeoutMs / 1000}s)`));
    }, timeoutMs);

    child.on("close", (code) => {
      clearTimeout(killTimer);
      if (code !== 0) {
        const stderr = Buffer.concat(errorChunks).toString().trim();
        reject(new Error(`subprocess Aion terminou com código ${code}${stderr ? `: ${stderr}` : ""}`));
        return;
      }
      const raw = Buffer.concat(chunks).toString().trim();
      try {
        const data = JSON.parse(raw) as AionResponse;
        resolve(data.reply);
      } catch {
        resolve(raw);
      }
    });

    child.on("error", (err) => {
      clearTimeout(killTimer);
      reject(new Error(`subprocess Aion não pôde ser iniciado: ${err.message}`));
    });

    child.stdin.write(JSON.stringify({ prompt, contexto }) + "\n");
    child.stdin.end();
  });
}

let warnLog = true;

export async function perguntarAion(
  prompt: string,
  contexto: AionContext = {},
): Promise<string> {
  const mode = envMode()
  const apiUrl = envApiUrl()
  const subprocessCmd = envCmd()
  const subprocessArgs = envArgs()
  const timeoutMs = envTimeout()

  if (warnLog) {
    console.log(`[aion] modo=${mode} url=${mode === "api" ? apiUrl : `${subprocessCmd} ${subprocessArgs.join(" ")}`} timeout=${timeoutMs}ms retries=${MAX_RETRIES}`);
    warnLog = false;
  }

  const method = mode === "subprocess" ? viaSubprocess : viaHttp;

  const ctxFingerprint = createHash("sha256").update(JSON.stringify(contexto)).digest("hex").slice(0, 8);
  console.log(`[aion] → prompt="${prompt.slice(0, 80)}..." contexto=${ctxFingerprint}`);

  let lastError: Error | null = null;

  for (let tentativa = 1; tentativa <= MAX_RETRIES; tentativa++) {
    try {
      const reply = await method(prompt, contexto, tentativa);
      console.log(`[aion] ← reply="${reply.slice(0, 120)}..."`);
      return reply;
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err));
      console.error(`[aion] ✕ tentativa ${tentativa}/${MAX_RETRIES} falhou:`, lastError.message);

      if (tentativa < MAX_RETRIES) {
        const espera = 2000 * tentativa
        console.log(`[aion]   aguardando ${espera}ms antes de tentar novamente...`)
        await new Promise((r) => setTimeout(r, espera))
      }
    }
  }

  const erroFinal = lastError!
  console.error(`[aion] ✕ TODAS as ${MAX_RETRIES} tentativas falharam. Último erro:`, erroFinal.message)

  erroFinal.message = `Aion: ${categorizarErro(erroFinal, apiUrl, timeoutMs)}`
  throw erroFinal
}
