export interface EmpresaBruta {
  nome: string
  telefone?: string
  endereco?: string
  cidade: string
  categoria?: string
  site?: string
  nota?: number
  quantidade_reviews?: number
  latitude: number
  longitude: number
  place_id_externo: string
  horario?: string
}

export interface BuscaEmpresasProvider {
  buscar(params: { nicho: string; cidade: string; limite: number }): Promise<EmpresaBruta[]>
}
