export interface RadarParams {
  nicho: string;
  cidade: string;
  limite?: number;
}

export interface Empresa {
  id?: number;
  nome: string;
  telefone: string | null;
  endereco: string | null;
  cidade: string;
  categoria: string | null;
  site: string | null;
  nota: number | null;
  quantidade_reviews: number | null;
  latitude: number | null;
  longitude: number | null;
  place_id: string;
  horario: string | null;
  data_coleta: string;
}

export interface RadarProgresso {
  current: number;
  total: number;
  empresa: Empresa;
}
