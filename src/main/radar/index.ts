import { WebContents } from "electron"
import { BuscaEmpresasProvider, EmpresaBruta } from "./provider.js"
import { OverpassProvider } from "./providers/overpass.js"
import { GoogleProvider } from "./providers/google.js"
import { ApifyProvider } from "./providers/apify.js"
import { saveEmpresa } from "../storage/index.js"
import type { Empresa, RadarParams } from "./types.js"

interface ProviderWithLabel {
  provider: BuscaEmpresasProvider
  label: string
}

function getProvider(): ProviderWithLabel {
  const name = process.env.BUSCA_PROVIDER || "google"
  switch (name) {
    case "overpass":
      return { provider: new OverpassProvider(), label: "OpenStreetMap" }
    case "google":
      return { provider: new GoogleProvider(), label: "Google Places" }
    case "apify":
      return { provider: new ApifyProvider(), label: "Apify (Google Maps)" }
    default:
      throw new Error(
        `BUSCA_PROVIDER inválido: "${name}". Use "overpass", "google" ou "apify".`,
      )
  }
}

export async function radarBuscar(
  params: RadarParams,
  sender: WebContents,
): Promise<{ total: number; empresas: Empresa[] }> {
  const { nicho, cidade } = params
  const limite = params.limite ?? 50

  const { provider, label } = getProvider()
  sender.send("radar:status", { message: `Buscando via ${label}...`, provider: process.env.BUSCA_PROVIDER || "google" })

  let brutas: EmpresaBruta[]
  try {
    brutas = await provider.buscar({ nicho, cidade, limite })
  } catch (err) {
    console.error("[radar] Erro na busca:", err)
    throw err
  }

  console.log(`[radar] Busca concluída: ${brutas.length} empresas retornadas pelo provedor`)

  let acumulado = 0
  const totalEsperado = Math.min(limite, brutas.length)
  const todas: Empresa[] = []

  for (const b of brutas) {
    if (acumulado >= limite) break

    const empresa: Empresa = {
      nome: b.nome,
      telefone: b.telefone ?? null,
      endereco: b.endereco ?? null,
      cidade,
      categoria: b.categoria ?? null,
      site: b.site ?? null,
      nota: b.nota ?? null,
      quantidade_reviews: b.quantidade_reviews ?? null,
      latitude: b.latitude,
      longitude: b.longitude,
      place_id: b.place_id_externo,
      horario: b.horario ?? null,
      data_coleta: new Date().toISOString(),
    }

    try {
      const salva = saveEmpresa(empresa)
      todas.push(salva)
    } catch (err) {
      console.error(`[radar] Erro ao salvar "${b.nome}":`, err)
    } finally {
      acumulado++
      sender.send("radar:progresso", {
        current: acumulado,
        total: totalEsperado,
        empresa,
      })
    }
  }

  const salvas = todas.length
  console.log(`[radar] Salvamento concluído: ${salvas} salvas de ${acumulado} processadas`)
  return { total: acumulado, empresas: todas }
}

export async function radarScan(params?: unknown) {
  return { message: "radar: varredura de mercado concluída", params }
}
