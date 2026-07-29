import { ipcMain } from "electron";
import { radarScan, radarBuscar } from "./radar/index.js";
import { diagnosticoAnalisar, processarPendentes } from "./diagnostico/index.js";
import { scoreCalcular, calcular as scoreCalcularAll } from "./score/index.js";
import { auditorVerificar, gerar as auditorGerar, gerarTopN as auditorGerarTopN } from "./auditor/index.js";
import { pipelineExecutar } from "./pipeline/index.js";
import { registrarResultado, listarResultados } from "./pipeline/resultado.js";
import { analytics } from "./pipeline/analytics.js";
import { exportarCSV } from "./pipeline/export.js";
import { aionQuery, perguntarAion } from "./aion/index.js";
import { disparar as whatsappDisparar, listarEnvios, leadsDisponiveis } from "./whatsapp/index.js";

export interface IpcResult<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
}

function wrap<T>(fn: (...args: unknown[]) => T | Promise<T>) {
  return async (_: Electron.IpcMainInvokeEvent, ...args: unknown[]): Promise<IpcResult<T>> => {
    try {
      const data = await fn(...args);
      return { success: true, data };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return { success: false, error: message };
    }
  };
}

export function registerIpcHandlers() {
  ipcMain.handle("ping", () => "pong");

  ipcMain.handle("radar:scan", wrap(radarScan));

  ipcMain.handle("radar:buscar", async (event, params) => {
    try {
      const result = await radarBuscar(params, event.sender);
      event.sender.send("radar:concluido", { success: true });
      return { success: true, data: result };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      event.sender.send("radar:concluido", { success: false, error: message });
      return { success: false, error: message };
    }
  });

  ipcMain.handle("diagnostico:analisar", wrap(diagnosticoAnalisar));

  ipcMain.handle("diagnostico:processarPendentes", async (event, empresaIds) => {
    try {
      const result = await processarPendentes(event.sender, empresaIds as number[] | undefined);
      return { success: true, data: result };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return { success: false, error: message };
    }
  });
  ipcMain.handle("score:calcular", wrap(scoreCalcular));

  ipcMain.handle("score:calcularTudo", async (event, empresaIds) => {
    try {
      const result = await scoreCalcularAll(event.sender, empresaIds as number[] | undefined);
      return { success: true, data: result };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return { success: false, error: message };
    }
  });
  ipcMain.handle("auditor:verificar", wrap(auditorVerificar));

  ipcMain.handle("auditor:gerar", async (_event, empresaId: number) => {
    try {
      const result = await auditorGerar(empresaId);
      return { success: true, data: result };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return { success: false, error: message };
    }
  });

  ipcMain.handle("auditor:gerarTopN", async (event, n: number) => {
    try {
      const result = await auditorGerarTopN(n, event.sender);
      return { success: true, data: result };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return { success: false, error: message };
    }
  });
  ipcMain.handle("pipeline:executar", wrap(pipelineExecutar));

  ipcMain.handle("pipeline:exportarCSV", async (_event, minScore: number) => {
    try {
      const filePath = await exportarCSV(minScore);
      return { success: true, data: { filePath } };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return { success: false, error: message };
    }
  });

  ipcMain.handle("pipeline:analytics", () => {
    try {
      return { success: true, data: analytics() };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return { success: false, error: message };
    }
  });

  ipcMain.handle("pipeline:registrarResultado", async (_event, params) => {
    try {
      const result = registrarResultado(params);
      return { success: true, data: result };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return { success: false, error: message };
    }
  });

  ipcMain.handle("pipeline:listarResultados", async (_event, empresaId: number) => {
    try {
      const result = listarResultados(empresaId);
      return { success: true, data: result };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return { success: false, error: message };
    }
  });
  ipcMain.handle("aion:query", wrap(aionQuery));

  ipcMain.handle("aion:perguntar", async (_event, prompt: string, contexto: Record<string, unknown>) => {
    try {
      const reply = await perguntarAion(prompt, contexto ?? {});
      return { success: true, data: { reply } };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return { success: false, error: message };
    }
  });

  ipcMain.handle("whatsapp:disparar", async (event, leadIds: number[]) => {
    try {
      const result = await whatsappDisparar(leadIds, event.sender);
      return { success: true, data: result };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return { success: false, error: message };
    }
  });

  ipcMain.handle("whatsapp:listarEnvios", async (_event, empresaId?: number) => {
    try {
      const result = listarEnvios(empresaId);
      return { success: true, data: result };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return { success: false, error: message };
    }
  });

  ipcMain.handle("whatsapp:leadsDisponiveis", () => {
    try {
      return { success: true, data: leadsDisponiveis() };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return { success: false, error: message };
    }
  });
}
