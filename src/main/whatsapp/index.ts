import { WebContents } from "electron"
import { getDb } from "../storage/index.js"
import { getDispatcher } from "./dispatcher.js"
import { dispararCampanha } from "./campanha.js"
import { LeadParaEnvio, EnvioWhatsApp } from "./types.js"

export async function disparar(
  leadIds: number[],
  sender: WebContents,
): Promise<{ enviados: number; erros: number }> {
  const db = getDb()

  const leads = db.prepare(`
    SELECT e.id as empresa_id, e.nome as empresa_nome, e.telefone, a.json_completo
    FROM empresas e
    JOIN auditorias a ON a.empresa_id = e.id
    WHERE e.id IN (${leadIds.map(() => "?").join(",")})
      AND e.telefone IS NOT NULL AND e.telefone != ''
  `).all(...leadIds) as Array<{
    empresa_id: number
    empresa_nome: string
    telefone: string
    json_completo: string
  }>

  const leadsParaEnvio: LeadParaEnvio[] = leads.map((l) => {
    let mensagem = ""
    try {
      const parsed = JSON.parse(l.json_completo)
      mensagem = parsed.mensagem_whatsapp ?? ""
    } catch {
      mensagem = ""
    }
    return {
      empresa_id: l.empresa_id,
      empresa_nome: l.empresa_nome,
      telefone: l.telefone,
      mensagem,
    }
  })

  const dispatcher = getDispatcher()

  const result = await dispararCampanha(leadsParaEnvio, dispatcher, (data) => {
    sender.send("whatsapp:progresso", data)
  })

  return result
}

export function listarEnvios(empresaId?: number): EnvioWhatsApp[] {
  const db = getDb()

  if (empresaId) {
    const rows = db.prepare(`
      SELECT ew.*, e.nome as empresa_nome
      FROM envios_whatsapp ew
      JOIN empresas e ON e.id = ew.empresa_id
      WHERE ew.empresa_id = ?
      ORDER BY ew.data_envio DESC
    `).all(empresaId) as EnvioWhatsApp[]
    return rows
  }

  const rows = db.prepare(`
    SELECT ew.*, e.nome as empresa_nome
    FROM envios_whatsapp ew
    JOIN empresas e ON e.id = ew.empresa_id
    ORDER BY ew.data_envio DESC
    LIMIT 200
  `).all() as EnvioWhatsApp[]
  return rows
}

export function leadsDisponiveis(): Array<{
  empresa_id: number
  empresa_nome: string
  telefone: string
  score: number
  resumo: string
  ja_enviado: boolean
}> {
  const db = getDb()

  const rows = db.prepare(`
    SELECT
      e.id as empresa_id,
      e.nome as empresa_nome,
      e.telefone,
      s.score,
      s.resumo,
      CASE WHEN ew.empresa_id IS NOT NULL THEN 1 ELSE 0 END as ja_enviado
    FROM empresas e
    JOIN scores s ON s.empresa_id = e.id
    LEFT JOIN (
      SELECT DISTINCT empresa_id FROM envios_whatsapp
    ) ew ON ew.empresa_id = e.id
    WHERE e.telefone IS NOT NULL AND e.telefone != ''
      AND EXISTS (SELECT 1 FROM auditorias WHERE empresa_id = e.id)
    ORDER BY s.score DESC
  `).all() as Array<{
    empresa_id: number
    empresa_nome: string
    telefone: string
    score: number
    resumo: string
    ja_enviado: number
  }>

  return rows.map((r) => ({
    ...r,
    ja_enviado: r.ja_enviado === 1,
  }))
}
