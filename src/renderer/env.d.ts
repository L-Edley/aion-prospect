interface RadarStatusData {
  message: string
  provider: string
}

interface ElectronAPI {
  ping: () => Promise<string>

  radar: {
    scan: (params?: unknown) => Promise<{ success: boolean; data?: unknown; error?: string }>
    buscar: (params: { nicho: string; cidade: string; limite?: number }) => Promise<{ success: boolean; data?: { total: number }; error?: string }>
    onProgresso: (callback: (data: { current: number; total: number; empresa: Record<string, unknown> }) => void) => () => void
    onStatus: (callback: (data: RadarStatusData) => void) => () => void
    onConcluido: (callback: (data: { success: boolean; error?: string }) => void) => () => void
  }

  diagnostico: {
    analisar: (params?: unknown) => Promise<{ success: boolean; data?: unknown; error?: string }>
    processarPendentes: () => Promise<{ success: boolean; data?: { total: number }; error?: string }>
    onProgresso: (callback: (data: { current: number; total: number; diagnostico: Record<string, unknown> }) => void) => () => void
  }

  score: {
    calcular: (params?: unknown) => Promise<{ success: boolean; data?: unknown; error?: string }>
    calcularTudo: () => Promise<{ success: boolean; data?: { total: number }; error?: string }>
    onProgresso: (callback: (data: { current: number; total: number; score: Record<string, unknown> }) => void) => () => void
  }

  auditor: {
    verificar: (params?: unknown) => Promise<{ success: boolean; data?: unknown; error?: string }>
    gerar: (empresaId: number) => Promise<{ success: boolean; data?: unknown; error?: string }>
    gerarTopN: (n: number) => Promise<{ success: boolean; data?: { total: number }; error?: string }>
    onProgresso: (callback: (data: { current: number; total: number }) => void) => () => void
  }

  pipeline: {
    executar: (params?: unknown) => Promise<{ success: boolean; data?: unknown; error?: string }>
    analytics: () => Promise<{ success: boolean; data?: unknown; error?: string }>
    exportarCSV: (minScore: number) => Promise<{ success: boolean; data?: { filePath: string }; error?: string }>
    registrarResultado: (params: { empresaId: number; status: string; motivo: string }) => Promise<{ success: boolean; data?: unknown; error?: string }>
    listarResultados: (empresaId: number) => Promise<{ success: boolean; data?: unknown; error?: string }>
  }

  aion: {
    query: (prompt?: unknown) => Promise<{ success: boolean; data?: unknown; error?: string }>
    perguntar: (prompt: string, contexto?: Record<string, unknown>) => Promise<{ success: boolean; data?: { reply: string }; error?: string }>
  }

  whatsapp: {
    disparar: (leadIds: number[]) => Promise<{ success: boolean; data?: { enviados: number; erros: number }; error?: string }>
    listarEnvios: (empresaId?: number) => Promise<{ success: boolean; data?: Array<{ id: number; empresa_id: number; empresa_nome: string; telefone: string; mensagem: string; status: string; data_envio: string; erro?: string }>; error?: string }>
    leadsDisponiveis: () => Promise<{ success: boolean; data?: Array<{ empresa_id: number; empresa_nome: string; telefone: string; score: number; resumo: string; ja_enviado: boolean }>; error?: string }>
    onProgresso: (callback: (data: { current: number; total: number; enviados: number; erros: number; status: string; empresa_nome: string }) => void) => () => void
  }
}

declare global {
  interface Window {
    electronAPI: ElectronAPI
  }
}
