import { getDb } from "../storage/index.js"
import { WhatsAppDispatcher, LeadParaEnvio, CampanhaResult } from "./types.js"

const MIN_SEGUNDOS = Number(process.env.WHATSAPP_MIN_DELAY) || 45
const MAX_SEGUNDOS = Number(process.env.WHATSAPP_MAX_DELAY) || 180
const MAX_POR_HORA = Number(process.env.WHATSAPP_MAX_POR_HORA) || 40
const MAX_POR_DIA = Number(process.env.WHATSAPP_MAX_POR_DIA) || 200

function randomizarDelay(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function contarEnviosNoPeriodo(horas: number): number {
  const db = getDb()
  const desde = new Date(Date.now() - horas * 3600 * 1000).toISOString()
  const row = db.prepare(
    `SELECT COUNT(*) as total FROM envios_whatsapp WHERE data_envio >= ?`
  ).get(desde) as { total: number }
  return row.total
}

export function registrarEnvio(
  empresaId: number,
  telefone: string,
  mensagem: string,
  status: "enviado" | "erro",
  erro?: string,
): void {
  const db = getDb()
  db.prepare(
    `INSERT INTO envios_whatsapp (empresa_id, telefone, mensagem, status, data_envio, erro)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(empresaId, telefone, mensagem, status, new Date().toISOString(), erro ?? null)
}

export async function dispararCampanha(
  leads: LeadParaEnvio[],
  dispatcher: WhatsAppDispatcher,
  onProgresso?: (data: {
    current: number
    total: number
    enviados: number
    erros: number
    status: string
    empresa_nome: string
  }) => void,
): Promise<CampanhaResult> {
  let enviados = 0
  let erros = 0

  for (let i = 0; i < leads.length; i++) {
    const lead = leads[i]

    // Rate limit check — pausa se bater limite por hora
    const enviadosNaHora = contarEnviosNoPeriodo(1)
    if (enviadosNaHora >= MAX_POR_HORA) {
      onProgresso?.({
        current: i,
        total: leads.length,
        enviados,
        erros,
        status: `Limite de ${MAX_POR_HORA}/hora atingido. Aguardando 1 minuto...`,
        empresa_nome: lead.empresa_nome,
      })
      await sleep(60_000)
    }

    const enviadosNoDia = contarEnviosNoPeriodo(24)
    if (enviadosNoDia >= MAX_POR_DIA) {
      onProgresso?.({
        current: i,
        total: leads.length,
        enviados,
        erros,
        status: `Limite de ${MAX_POR_DIA}/dia atingido. Campanha encerrada.`,
        empresa_nome: lead.empresa_nome,
      })
      break
    }

    onProgresso?.({
      current: i + 1,
      total: leads.length,
      enviados,
      erros,
      status: `Enviando para ${lead.empresa_nome}...`,
      empresa_nome: lead.empresa_nome,
    })

    const result = await dispatcher.enviar(lead.telefone, lead.mensagem)

    if (result.sucesso) {
      enviados++
      registrarEnvio(lead.empresa_id, lead.telefone, lead.mensagem, "enviado")
    } else {
      erros++
      registrarEnvio(lead.empresa_id, lead.telefone, lead.mensagem, "erro", result.erro)
    }

    if (i < leads.length - 1) {
      const delay = randomizarDelay(MIN_SEGUNDOS, MAX_SEGUNDOS)
      onProgresso?.({
        current: i + 1,
        total: leads.length,
        enviados,
        erros,
        status: `Aguardando ${delay}s antes do próximo envio...`,
        empresa_nome: lead.empresa_nome,
      })
      await sleep(delay * 1000)
    }
  }

  return { enviados, erros }
}
