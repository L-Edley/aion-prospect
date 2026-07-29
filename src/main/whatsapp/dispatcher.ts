import { WhatsAppDispatcher } from "./types.js"

function configOrThrow(key: string): string {
  const val = process.env[key]
  if (!val) throw new Error(`${key} não configurado no .env`)
  return val
}

export function formatarNumeroWhatsApp(numero: string): string {
  const limpo = numero.replace(/\D/g, "")
  return `${limpo}@s.whatsapp.net`
}

interface MegaApiError {
  status?: string
  message?: string
  error?: string
}

function extrairErroMega(body: unknown): string | null {
  if (!body || typeof body !== "object") return null
  const data = body as Record<string, unknown>

  if (typeof data.message === "string" && data.message) {
    const msg = data.message.toLowerCase()
    if (msg.includes("invalid number") || msg.includes("número inválido")) {
      return "Número inválido"
    }
    if (msg.includes("not connected") || msg.includes("disconnected") || msg.includes("desconectada")) {
      return "Instância desconectada"
    }
    if (msg.includes("contact") || msg.includes("contato")) {
      return "Limite de contato — o número de destino precisa ter seu contato salvo"
    }
    return data.message as string
  }

  if (typeof data.error === "string" && data.error) {
    return data.error
  }

  return null
}

export class MegaApiDispatcher implements WhatsAppDispatcher {
  private host: string
  private token: string
  private instance: string

  constructor() {
    this.host = configOrThrow("MEGA_API_HOST").replace(/\/+$/, "")
    this.token = configOrThrow("MEGA_API_TOKEN")
    this.instance = configOrThrow("MEGA_API_INSTANCE")
  }

  async enviar(numero: string, mensagem: string): Promise<{ sucesso: boolean; erro?: string }> {
    const numeroLimpo = numero.replace(/\D/g, "")

    if (!numeroLimpo || numeroLimpo.length < 10) {
      return { sucesso: false, erro: `Número inválido: ${numero}` }
    }

    const to = formatarNumeroWhatsApp(numero)

    try {
      const url = `${this.host}/rest/sendMessage/${this.instance}/text`

      const r = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${this.token}`,
        },
        body: JSON.stringify({
          messageData: {
            to,
            text: mensagem,
          },
        }),
      })

      let body: unknown = null
      const contentType = r.headers.get("content-type") ?? ""
      if (contentType.includes("json")) {
        try { body = await r.json() } catch { body = null }
      }

      if (!r.ok) {
        const erroApi = extrairErroMega(body)
        const text = body ? JSON.stringify(body).slice(0, 300) : await r.text().catch(() => "")
        return { sucesso: false, erro: erroApi ?? `Mega API HTTP ${r.status}: ${text}` }
      }

      const erroApi = extrairErroMega(body)
      if (erroApi) {
        return { sucesso: false, erro: erroApi }
      }

      return { sucesso: true }
    } catch (err) {
      return { sucesso: false, erro: err instanceof Error ? err.message : String(err) }
    }
  }
}

let _dispatcher: WhatsAppDispatcher | null = null

export function getDispatcher(): WhatsAppDispatcher {
  if (!_dispatcher) {
    _dispatcher = new MegaApiDispatcher()
  }
  return _dispatcher
}
