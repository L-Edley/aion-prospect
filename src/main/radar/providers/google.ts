import { BuscaEmpresasProvider, EmpresaBruta } from "../provider.js"
import { textSearch, textSearchNextPage, parsePlacesResult } from "../google-places.js"
import type { PlacesSearchResponse } from "../google-places.js"
import { waitForSlot } from "../../rate-limiter.js"

export class GoogleProvider implements BuscaEmpresasProvider {
  async buscar(params: { nicho: string; cidade: string; limite: number }): Promise<EmpresaBruta[]> {
    const data = await textSearch(params.nicho, params.cidade, Math.min(params.limite, 20))

    const empresas: EmpresaBruta[] = []
    let nextToken = data.nextPageToken

    for (const raw of data.places ?? []) {
      if (empresas.length >= params.limite) break
      const p = parsePlacesResult(raw)
      empresas.push({
        nome: p.displayName,
        telefone: p.nationalPhoneNumber ?? undefined,
        endereco: p.formattedAddress ?? undefined,
        cidade: params.cidade,
        categoria: p.types[0] ?? undefined,
        site: p.websiteUri ?? undefined,
        nota: p.rating ?? undefined,
        quantidade_reviews: p.userRatingCount ?? undefined,
        latitude: p.location?.latitude ?? 0,
        longitude: p.location?.longitude ?? 0,
        place_id_externo: p.id,
        horario: p.openingHours ?? undefined,
      })
    }

    let pages = 1
    while (nextToken && empresas.length < params.limite && pages < 5) {
      await waitForSlot("google-places", 300)
      let next: PlacesSearchResponse
      try {
        next = await textSearchNextPage(nextToken)
      } catch {
        break
      }
      for (const raw of next.places ?? []) {
        if (empresas.length >= params.limite) break
        const p = parsePlacesResult(raw)
        empresas.push({
          nome: p.displayName,
          telefone: p.nationalPhoneNumber ?? undefined,
          endereco: p.formattedAddress ?? undefined,
          cidade: params.cidade,
          categoria: p.types[0] ?? undefined,
          site: p.websiteUri ?? undefined,
          nota: p.rating ?? undefined,
          quantidade_reviews: p.userRatingCount ?? undefined,
          latitude: p.location?.latitude ?? 0,
          longitude: p.location?.longitude ?? 0,
          place_id_externo: p.id,
          horario: p.openingHours ?? undefined,
        })
      }
      nextToken = next.nextPageToken
      pages++
    }

    return empresas
  }
}
