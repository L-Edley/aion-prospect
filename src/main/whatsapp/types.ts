export interface WhatsAppDispatcher {
  enviar(numero: string, mensagem: string): Promise<{ sucesso: boolean; erro?: string }>
}

export interface LeadParaEnvio {
  empresa_id: number
  empresa_nome: string
  telefone: string
  mensagem: string
}

export interface EnvioWhatsApp {
  id?: number
  empresa_id: number
  empresa_nome?: string
  telefone: string
  mensagem: string
  status: "enviado" | "erro"
  data_envio: string
  erro?: string
}

export interface ProgressoCampanha {
  current: number
  total: number
  enviados: number
  erros: number
  status: string
  empresa_nome: string
}

export interface CampanhaResult {
  enviados: number
  erros: number
}
