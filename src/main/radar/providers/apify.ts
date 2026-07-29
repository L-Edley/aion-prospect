import { BuscaEmpresasProvider, EmpresaBruta } from "../provider.js"

const APIFY_BASE = "https://api.apify.com/v2"
const DEFAULT_ACTOR_ID = "compass/crawler-google-places"
const POLL_INTERVAL_MS = 3000
const MAX_POLL_TIME_MS = 180_000

function getToken(): string {
  const t = process.env.APIFY_API_TOKEN
  if (!t) throw new Error("APIFY_API_TOKEN não configurado no .env")
  return t
}

function getActorId(): string {
  return process.env.APIFY_ACTOR_ID || DEFAULT_ACTOR_ID
}

interface ApifyRun {
  id: string
  status: string
  defaultDatasetId?: string
}

function gerarVariacoesBusca(nicho: string, cidade: string): string[] {
  const base = `${nicho} em ${cidade}`
  const vars: string[] = [base, `${nicho} ${cidade}`, `${nicho} perto de ${cidade}`]

  if (cidade.includes(" ")) {
    const partes = cidade.split(" ")
    if (partes.length >= 2) {
      vars.push(`${nicho} ${partes[0]}`)
      vars.push(`${nicho} ${partes[partes.length - 1]}`)
    }
  }

  const seen = new Set<string>()
  return vars.filter((v) => {
    const lower = v.toLowerCase()
    if (seen.has(lower)) return false
    seen.add(lower)
    return true
  })
}

async function startRun(searchString: string, limite: number): Promise<ApifyRun> {
  const token = getToken()
  const actorId = getActorId()
  const actorIdUrl = actorId.replace(/\//g, "~")
  const url = `${APIFY_BASE}/acts/${actorIdUrl}/runs?token=${token}`

  const body = {
    searchStringsArray: [searchString],
    maxCrawledPlaces: Math.max(20, Math.min(limite, 100)),
    maxImages: 0,
  }

  const r = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  })

  if (!r.ok) {
    const text = await r.text()
    throw new Error(`Apify: falha ao iniciar run (${r.status}): ${text.slice(0, 200)}`)
  }

  const data = (await r.json()) as { data: ApifyRun }
  console.log(`[apify] Run iniciada: id=${data.data.id} query="${searchString.slice(0, 40)}"`)
  return data.data
}

async function pollRun(runId: string): Promise<{ datasetId: string }> {
  const token = getToken()
  const actorId = getActorId()
  const actorIdUrl = actorId.replace(/\//g, "~")
  const url = `${APIFY_BASE}/acts/${actorIdUrl}/runs/${runId}?token=${token}`

  const deadline = Date.now() + MAX_POLL_TIME_MS

  while (Date.now() < deadline) {
    const r = await fetch(url)
    if (!r.ok) {
      throw new Error(`Apify: erro ao verificar status (${r.status})`)
    }

    const data = (await r.json()) as { data: ApifyRun }
    const { status, defaultDatasetId } = data.data
    const elapsed = Math.round((Date.now() - (deadline - MAX_POLL_TIME_MS)) / 1000)

    console.log(`[apify] Poll run=${runId.slice(0, 8)} status=${status} elapsed=${elapsed}s`)

    switch (status) {
      case "SUCCEEDED":
        if (!defaultDatasetId) throw new Error("Apify: run SUCCEEDED sem defaultDatasetId")
        console.log(`[apify] Run concluída: datasetId=${defaultDatasetId}`)
        return { datasetId: defaultDatasetId }

      case "FAILED":
        throw new Error(`Apify: run FAILED — a execução do crawler falhou`)

      case "ABORTED":
        throw new Error(`Apify: run ABORTED — a execução foi abortada`)

      case "TIMED-OUT":
        throw new Error(`Apify: run TIMED-OUT — a execução excedeu o tempo limite do Apify`)

      case "RUNNING":
      case "READY":
        break

      default:
        console.warn(`[apify] Status desconhecido: ${status}`)
    }

    await new Promise((r) => setTimeout(r, POLL_INTERVAL_MS))
  }

  throw new Error(`Apify: tempo máximo de polling excedido (${MAX_POLL_TIME_MS / 1000}s)`)
}

async function fetchResults(datasetId: string): Promise<Record<string, unknown>[]> {
  const token = getToken()
  const url = `${APIFY_BASE}/datasets/${datasetId}/items?token=${token}&format=json&limit=9999`

  const r = await fetch(url)
  if (!r.ok) {
    const text = await r.text()
    throw new Error(`Apify: erro ao buscar dataset (${r.status}): ${text.slice(0, 200)}`)
  }

  return r.json() as Promise<Record<string, unknown>[]>
}

function mapResults(items: Record<string, unknown>[], cidade: string): EmpresaBruta[] {
  const out: EmpresaBruta[] = []
  const seen = new Set<string>()

  for (const item of items) {
    const title = item.title as string | undefined
    if (!title) continue

    const openingHours = item.openingHours
    const location = item.location as { lat?: number; lng?: number } | undefined

    let horario: string | undefined
    if (Array.isArray(openingHours)) {
      horario = (openingHours as Array<{ day: string; hours: string }>)
        .map((o) => `${o.day}: ${o.hours}`).join(" | ")
    } else if (typeof openingHours === "string") {
      horario = openingHours
    } else if (openingHours && typeof openingHours === "object" && "hours" in (openingHours as Record<string, unknown>)) {
      horario = (openingHours as { hours?: string }).hours
    }

    const placeId = (item.placeId as string) ?? title
    if (seen.has(placeId)) continue
    seen.add(placeId)

    out.push({
      nome: title,
      telefone: (item.phone as string) ?? undefined,
      endereco: (item.address as string) ?? undefined,
      cidade,
      categoria: (item.categoryName ?? item.category) as string | undefined,
      site: (item.website as string) ?? undefined,
      nota: (item.totalScore as number) ?? undefined,
      quantidade_reviews: (item.reviewsCount as number) ?? undefined,
      latitude: location?.lat ?? 0,
      longitude: location?.lng ?? 0,
      place_id_externo: placeId,
      horario,
    })
  }

  return out
}

export class ApifyProvider implements BuscaEmpresasProvider {
  async buscar(params: {
    nicho: string
    cidade: string
    limite: number
  }): Promise<EmpresaBruta[]> {
    const variacoes = gerarVariacoesBusca(params.nicho, params.cidade)
    const limitePorBusca = Math.max(20, Math.min(Math.ceil(params.limite / variacoes.length), 60))
    const CONCORRENCIA = 2

    console.log(`[apify] Buscando com ${variacoes.length} variações (concorrência=${CONCORRENCIA}): ${variacoes.join(" | ")}`)

    const allItems: Record<string, unknown>[] = []

    for (let i = 0; i < variacoes.length; i += CONCORRENCIA) {
      const batch = variacoes.slice(i, i + CONCORRENCIA)
      const resultados = await Promise.allSettled(
        batch.map((q) =>
          startRun(q, limitePorBusca).then((run) => pollRun(run.id).then((r) => fetchResults(r.datasetId))),
        ),
      )

      for (const r of resultados) {
        if (r.status === "fulfilled") {
          allItems.push(...r.value)
        } else {
          console.error(`[apify] Uma das buscas falhou:`, r.reason)
        }
      }
    }

    console.log(`[apify] Total bruto de itens (antes da dedup): ${allItems.length}`)
    const empresas = mapResults(allItems, params.cidade)
    console.log(`[apify] Total após dedup: ${empresas.length} empresas`)

    return empresas.slice(0, params.limite)
  }
}
