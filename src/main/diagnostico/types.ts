export interface DiagnosticoResult {
  empresa_id: number;
  empresa_nome: string;
  tem_site: boolean;
  site_lento: boolean | null;
  tem_ssl: boolean | null;
  dominio_proprio: boolean | null;
  nota: number | null;
  qtd_reviews: number | null;
  horario_preenchido: boolean;
  data_diagnostico: string;
}

export interface DiagnosticoProgresso {
  current: number;
  total: number;
  diagnostico: DiagnosticoResult;
}
