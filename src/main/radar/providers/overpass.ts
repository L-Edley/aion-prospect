import { BuscaEmpresasProvider, EmpresaBruta } from "../provider.js"
import { waitForSlot } from "../../rate-limiter.js"

type TagGroup = string[]

// Each niche maps to an array of tag groups (OR'd together).
// Each tag group is itself an array of tag filters (AND'd together).
const NICHO_TAGS: Record<string, TagGroup[]> = {
  restaurante: [
    ["amenity=restaurant"],
    ["amenity=fast_food", "cuisine=italian"],
  ],
  padaria: [["shop=bakery"]],
  pizzaria: [["amenity=restaurant", "cuisine=pizza"]],
  bar: [["amenity=bar"], ["amenity=pub"]],
  lanchonete: [["amenity=fast_food"]],
  academia: [["leisure=fitness_centre"], ["leisure=sports_centre"]],
  "academia de musculacao": [["leisure=fitness_centre"]],
  dentista: [
    ["amenity=dentist"],
    ["healthcare=dentist"],
  ],
  "clinica odontologica": [
    ["amenity=dentist"],
    ["healthcare=dentist"],
  ],
  medico: [
    ["amenity=doctors"],
    ["healthcare=doctor"],
  ],
  consultorio: [
    ["amenity=doctors"],
    ["healthcare=doctor"],
  ],
  "clinica medica": [
    ["amenity=clinic"],
    ["healthcare=clinic"],
  ],
  clinica: [
    ["amenity=clinic"],
    ["healthcare=clinic"],
  ],
  farmacia: [["amenity=pharmacy"], ["shop=chemist"]],
  hospital: [["amenity=hospital"], ["healthcare=hospital"]],
  mercado: [["shop=supermarket"], ["shop=convenience"]],
  supermercado: [["shop=supermarket"]],
  advogado: [["office=lawyer"]],
  "escritorio de advocacia": [["office=lawyer"]],
  cabeleireiro: [
    ["shop=hairdresser"],
    ["shop=beauty"],
  ],
  "salao de beleza": [
    ["shop=hairdresser"],
    ["shop=beauty"],
  ],
  oficina: [["shop=car_repair"]],
  "oficina mecanica": [["shop=car_repair"]],
  mecanico: [["shop=car_repair"]],
  "pet shop": [["shop=pet"]],
  "loja de roupas": [["shop=clothes"]],
  "auto escola": [["amenity=driving_school"]],
  hotel: [["tourism=hotel"], ["tourism=guest_house"]],
  construtora: [["office=construction_company"]],
  imobiliaria: [["office=real_estate_agent"]],
  contabilista: [["office=accountant"]],
}

function buildTagGroups(nicho: string): TagGroup[] {
  const lower = nicho.toLowerCase().trim()
  if (NICHO_TAGS[lower]) return NICHO_TAGS[lower]

  const safe = lower.replace(/[^a-zà-ÿ0-9 ]/g, "").trim()
  if (safe) {
    const escaped = safe.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
    return [[`name~"${escaped}",i`]]
  }

  return []
}

function cidadeSemEstado(cidade: string): string {
  return cidade
    .replace(
      /\s*[-–—/]\s*(SP|RJ|MG|RS|PR|SC|BA|PE|CE|GO|ES|MS|MT|DF|AL|AP|AM|MA|PA|PB|PI|RN|RO|RR|SE|TO)$/i,
      "",
    )
    .trim()
}

const nominatimCache = new Map<string, {
  lat: number
  lon: number
  bbox: string
  osmType: string
  osmId: number
}>()

async function geocodeCity(cidade: string) {
  const clean = cidadeSemEstado(cidade)
  const cached = nominatimCache.get(clean)
  if (cached) return cached

  await waitForSlot("nominatim", 1100)
  const r = await fetch(
    `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(clean)}&format=json&limit=1&accept-language=pt`,
    { headers: { "User-Agent": "AionProspect/1.0" } },
  )
  if (!r.ok) throw new Error(`Nominatim erro ${r.status}`)
  const data = await r.json() as Array<{
    lat: string
    lon: string
    boundingbox?: [string, string, string, string]
    osm_type?: string
    osm_id?: number
  }>
  if (!data.length) throw new Error(`Cidade "${cidade}" não encontrada`)

  const raw = data[0]
  let bbox: string
  if (raw.boundingbox?.length === 4) {
    const [south, north, west, east] = raw.boundingbox.map(Number)
    bbox = `${south},${west},${north},${east}`
  } else {
    const d = 0.05
    bbox = `${Number.parseFloat(raw.lat) - d},${Number.parseFloat(raw.lon) - d},${Number.parseFloat(raw.lat) + d},${Number.parseFloat(raw.lon) + d}`
  }

  const result = {
    lat: Number.parseFloat(raw.lat),
    lon: Number.parseFloat(raw.lon),
    bbox,
    osmType: raw.osm_type ?? "relation",
    osmId: raw.osm_id ?? 0,
  }
  nominatimCache.set(clean, result)
  return result
}

interface GeoInfo {
  lat: number
  lon: number
  bbox: string
  osmType: string
  osmId: number
}

interface OverpassElement {
  type: "node" | "way" | "relation"
  id: number
  lat?: number
  lon?: number
  center?: { lat: number; lon: number }
  tags?: Record<string, string>
}

interface OverpassResponse {
  elements: OverpassElement[]
}

function buildOverpassQuery(
  geo: GeoInfo,
  tagGroups: TagGroup[],
  elemType: string,
  limite: number,
  useArea: boolean,
): string {
  const areaPart = useArea
    ? `area:${3600000000 + geo.osmId}`
    : geo.bbox

  const clauses = tagGroups.map((group) => {
    const filters = group.map((t) => `[${t}]`).join("")
    return `${elemType}${filters}(${areaPart})`
  })

  return `[out:json][timeout:45][maxsize:30000000];(${clauses.join(";")};);out center ${limite};`
}

async function fetchOverpass(query: string): Promise<OverpassResponse> {
  const maxRetries = 5
  let lastErr: Error | undefined

  for (let attempt = 0; attempt < maxRetries; attempt++) {
    if (attempt > 0) {
      await new Promise((r) => setTimeout(r, Math.min(1000 * 2 ** attempt, 15000)))
    }

    await waitForSlot("overpass", 3000)

    const r = await fetch("https://overpass-api.de/api/interpreter", {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Accept: "application/json",
        "User-Agent": "AionProspect/1.0",
      },
      body: `data=${encodeURIComponent(query)}`,
    })

    if (r.ok) {
      const ct = r.headers.get("content-type") ?? ""
      if (ct.includes("json")) return r.json()
      const text = await r.text()
      throw new Error(`Overpass: resposta inesperada (${ct}): ${text.slice(0, 200)}`)
    }

    if (r.status === 429) {
      lastErr = new Error("Overpass: limite de requisições excedido. Aguarde e tente novamente.")
      continue
    }

    if (r.status === 504) {
      lastErr = new Error("Overpass: a consulta excedeu o tempo limite para esta região. Tente uma cidade menor.")
      continue
    }

    const text = await r.text()
    throw new Error(`Overpass erro ${r.status}: ${text.slice(0, 200)}`)
  }

  throw lastErr ?? new Error("Overpass: falha ao consultar. Tente novamente mais tarde.")
}

function extractResults(
  data: OverpassResponse,
  tagGroups: TagGroup[],
  cidade: string,
): EmpresaBruta[] {
  if (!data.elements) return []
  const seen = new Set<string>()
  const out: EmpresaBruta[] = []

  for (const el of data.elements) {
    const tags = el.tags ?? {}
    const nome = tags.name
    if (!nome) continue

    const lat = el.lat ?? el.center?.lat
    const lon = el.lon ?? el.center?.lon
    if (lat == null || lon == null) continue

    const placeId = `${el.type}/${el.id}`
    if (seen.has(placeId)) continue
    seen.add(placeId)

    const firstTag = tagGroups[0]?.[0] ?? ""
    out.push({
      nome,
      telefone: tags.phone,
      endereco:
        [tags["addr:street"], tags["addr:housenumber"]]
          .filter(Boolean)
          .join(", ") || undefined,
      cidade: tags["addr:city"] || cidade,
      categoria: firstTag.split("=").pop() || undefined,
      site: tags.website || tags["contact:website"] || undefined,
      nota: undefined,
      quantidade_reviews: undefined,
      latitude: lat,
      longitude: lon,
      place_id_externo: placeId,
      horario: tags.opening_hours,
    })
  }

  return out
}

export class OverpassProvider implements BuscaEmpresasProvider {
  async buscar(params: {
    nicho: string
    cidade: string
    limite: number
  }): Promise<EmpresaBruta[]> {
    const tagGroups = buildTagGroups(params.nicho)
    if (tagGroups.length === 0) return []

    const geo = await geocodeCity(params.cidade)
    const useArea = geo.osmType === "relation" && geo.osmId > 0

    const runQuery = (elemType: string) =>
      fetchOverpass(buildOverpassQuery(geo, tagGroups, elemType, params.limite, useArea))
        .then((d) => extractResults(d, tagGroups, params.cidade))

    const runBbox = (elemType: string) =>
      fetchOverpass(buildOverpassQuery(geo, tagGroups, elemType, params.limite, false))
        .then((d) => extractResults(d, tagGroups, params.cidade))

    const results: EmpresaBruta[] = []

    try {
      results.push(...await runQuery("node"))
    } catch {
      results.push(...await runBbox("node"))
    }

    if (results.length < params.limite) {
      try {
        const more = await runQuery("way,relation")
        results.push(...more)
      } catch {
        const more = await runBbox("way,relation")
        results.push(...more)
      }
    }

    return results.slice(0, params.limite)
  }
}
