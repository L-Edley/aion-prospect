import { contextBridge, ipcRenderer } from "electron";

const api = {
  ping: () => ipcRenderer.invoke("ping"),

  radar: {
    scan: (params?: unknown) => ipcRenderer.invoke("radar:scan", params),
    buscar: (params: { nicho: string; cidade: string; limite?: number }) =>
      ipcRenderer.invoke("radar:buscar", params),
    onProgresso: (callback: (data: unknown) => void) => {
      const handler = (_: unknown, data: unknown) => callback(data);
      ipcRenderer.on("radar:progresso", handler);
      return () => ipcRenderer.removeListener("radar:progresso", handler);
    },
    onStatus: (callback: (data: { message: string; provider: string }) => void) => {
      const handler = (_: unknown, data: { message: string; provider: string }) => callback(data);
      ipcRenderer.on("radar:status", handler);
      return () => ipcRenderer.removeListener("radar:status", handler);
    },
    onConcluido: (callback: (data: { success: boolean; error?: string }) => void) => {
      const handler = (_: unknown, data: { success: boolean; error?: string }) => callback(data);
      ipcRenderer.on("radar:concluido", handler);
      return () => ipcRenderer.removeListener("radar:concluido", handler);
    },
  },

  diagnostico: {
    analisar: (params?: unknown) => ipcRenderer.invoke("diagnostico:analisar", params),
    processarPendentes: (empresaIds?: number[]) => ipcRenderer.invoke("diagnostico:processarPendentes", empresaIds),
    onProgresso: (callback: (data: unknown) => void) => {
      const handler = (_: unknown, data: unknown) => callback(data);
      ipcRenderer.on("diagnostico:progresso", handler);
      return () => ipcRenderer.removeListener("diagnostico:progresso", handler);
    },
  },

  score: {
    calcular: (params?: unknown) => ipcRenderer.invoke("score:calcular", params),
    calcularTudo: (empresaIds?: number[]) => ipcRenderer.invoke("score:calcularTudo", empresaIds),
    onProgresso: (callback: (data: unknown) => void) => {
      const handler = (_: unknown, data: unknown) => callback(data);
      ipcRenderer.on("score:progresso", handler);
      return () => ipcRenderer.removeListener("score:progresso", handler);
    },
  },

  auditor: {
    verificar: (params?: unknown) => ipcRenderer.invoke("auditor:verificar", params),
    gerar: (empresaId: number) => ipcRenderer.invoke("auditor:gerar", empresaId),
    gerarTopN: (n: number) => ipcRenderer.invoke("auditor:gerarTopN", n),
    onProgresso: (callback: (data: unknown) => void) => {
      const handler = (_: unknown, data: unknown) => callback(data);
      ipcRenderer.on("auditor:progresso", handler);
      return () => ipcRenderer.removeListener("auditor:progresso", handler);
    },
  },

  pipeline: {
    executar: (params?: unknown) => ipcRenderer.invoke("pipeline:executar", params),
    analytics: () => ipcRenderer.invoke("pipeline:analytics"),
    exportarCSV: (minScore: number) => ipcRenderer.invoke("pipeline:exportarCSV", minScore),
    registrarResultado: (params: {
      empresaId: number;
      status: "fechou" | "nao_fechou";
      motivo: "preco" | "sem_interesse" | "ja_possui_fornecedor" | "vai_pensar" | "sem_orcamento";
    }) => ipcRenderer.invoke("pipeline:registrarResultado", params),
    listarResultados: (empresaId: number) => ipcRenderer.invoke("pipeline:listarResultados", empresaId),
  },

  aion: {
    query: (prompt?: unknown) => ipcRenderer.invoke("aion:query", prompt),
    perguntar: (prompt: string, contexto?: Record<string, unknown>) =>
      ipcRenderer.invoke("aion:perguntar", prompt, contexto),
  },

  whatsapp: {
    disparar: (leadIds: number[]) => ipcRenderer.invoke("whatsapp:disparar", leadIds),
    listarEnvios: (empresaId?: number) => ipcRenderer.invoke("whatsapp:listarEnvios", empresaId),
    leadsDisponiveis: () => ipcRenderer.invoke("whatsapp:leadsDisponiveis"),
    onProgresso: (callback: (data: {
      current: number;
      total: number;
      enviados: number;
      erros: number;
      status: string;
      empresa_nome: string;
    }) => void) => {
      const handler = (_: unknown, data: {
        current: number;
        total: number;
        enviados: number;
        erros: number;
        status: string;
        empresa_nome: string;
      }) => callback(data);
      ipcRenderer.on("whatsapp:progresso", handler);
      return () => ipcRenderer.removeListener("whatsapp:progresso", handler);
    },
  },
};

contextBridge.exposeInMainWorld("electronAPI", api);
