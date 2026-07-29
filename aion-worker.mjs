import { createInterface } from "node:readline"

const API_KEY = process.env.OPENAI_API_KEY || process.env.OPENROUTER_API_KEY || ""
const API_BASE = process.env.AION_API_BASE || "https://openrouter.ai/api/v1"
const MODEL = process.env.AION_MODEL || "openai/gpt-4o-mini"

const rl = createInterface({ input: process.stdin })

rl.on("line", async (line) => {
  try {
    const { prompt, contexto } = JSON.parse(line)
    const reply = await consultarLLM(prompt, contexto)
    process.stdout.write(JSON.stringify({ reply }) + "\n")
  } catch (err) {
    process.stdout.write(JSON.stringify({ reply: `Erro: ${err.message}` }) + "\n")
  }
})

async function consultarLLM(prompt, contexto) {
  if (!API_KEY) {
    return `[Aion offline] Resposta simulada para: "${prompt.slice(0, 80)}..."`
  }

  const res = await fetch(`${API_BASE}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${API_KEY}`,
      "HTTP-Referer": "https://github.com/anomalyco/opencode",
      "X-Title": "Aion Prospect",
    },
    body: JSON.stringify({
      model: MODEL,
      messages: [
        { role: "system", content: "Você é um assistente de prospecção comercial. Seja direto e prático." },
        { role: "user", content: prompt },
      ],
      temperature: 0.3,
    }),
  })

  if (!res.ok) {
    const text = await res.text().catch(() => "")
    throw new Error(`API ${res.status}: ${text.slice(0, 200)}`)
  }

  const data = await res.json()
  return data.choices?.[0]?.message?.content ?? "Sem resposta"
}
