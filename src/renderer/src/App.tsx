import { useState, useRef, useCallback } from "react";

declare global {
  interface Window {
    electronAPI: {
      ping: () => Promise<string>;
      radar: {
        scan: (params?: unknown) => Promise<{ success: boolean; data?: unknown; error?: string }>;
        buscar: (params: {
          nicho: string;
          cidade: string;
          limite?: number;
        }) => Promise<{ success: boolean; data?: { total: number; empresas: EmpresaItem[] }; error?: string }>;
        onProgresso: (callback: (data: {
          current: number;
          total: number;
          empresa: {
            nome: string;
            telefone: string | null;
            endereco: string | null;
            cidade: string;
            nota: number | null;
            site: string | null;
          };
        }) => void) => () => void;
      };
      diagnostico: {
        analisar: (params?: unknown) => Promise<{ success: boolean; data?: unknown; error?: string }>;
        processarPendentes: (empresaIds?: number[]) => Promise<{ success: boolean; data?: { total: number }; error?: string }>;
        onProgresso: (callback: (data: {
          current: number;
          total: number;
          diagnostico: {
            empresa_id: number;
            empresa_nome: string;
            tem_site: boolean;
            site_lento: boolean | null;
            tem_ssl: boolean | null;
            dominio_proprio: boolean | null;
            nota: number | null;
            qtd_reviews: number | null;
            horario_preenchido: boolean;
          };
        }) => void) => () => void;
      };
      score: {
        calcular: (params?: unknown) => Promise<{ success: boolean; data?: unknown; error?: string }>;
        calcularTudo: (empresaIds?: number[]) => Promise<{ success: boolean; data?: { total: number }; error?: string }>;
        onProgresso: (callback: (data: {
          current: number;
          total: number;
          score: {
            empresa_id: number;
            empresa_nome: string;
            score: number;
            resumo: string;
          };
        }) => void) => () => void;
      };
      auditor: {
        verificar: (params?: unknown) => Promise<{ success: boolean; data?: unknown; error?: string }>;
        gerar: (empresaId: number) => Promise<{
          success: boolean;
          data?: {
            empresa_id: number;
            empresa_nome: string;
            auditoria: AuditoriaData;
            data_geracao: string;
          };
          error?: string;
        }>;
        gerarTopN: (n: number) => Promise<{ success: boolean; data?: unknown; error?: string }>;
        onProgresso: (callback: (data: {
          current: number;
          total: number;
          auditoria: {
            empresa_id: number;
            empresa_nome: string;
            auditoria: AuditoriaData;
            data_geracao: string;
          };
        }) => void) => () => void;
      };
      pipeline: {
        executar: (params?: unknown) => Promise<{ success: boolean; data?: unknown; error?: string }>;
        registrarResultado: (params: {
          empresaId: number;
          status: "fechou" | "nao_fechou";
          motivo: "preco" | "sem_interesse" | "ja_possui_fornecedor" | "vai_pensar" | "sem_orcamento";
        }) => Promise<{ success: boolean; data?: { id: number; status: string; motivo: string; data: string }; error?: string }>;
        listarResultados: (empresaId: number) => Promise<{
          success: boolean;
          data?: Array<{ id: number; empresa_id: number; status: string; motivo: string; data: string }>;
          error?: string;
        }>;
        analytics: () => Promise<{
          success: boolean;
          data?: {
            porCategoria: Array<{ categoria: string; total: number; fechou: number; taxa: number }>;
            porFaixaScore: Array<{ faixa: string; total: number; fechou: number; taxa: number }>;
            motivoMaisComum: { motivo: string; count: number } | null;
            melhorCategoria: { categoria: string; taxa: number } | null;
          };
          error?: string;
        }>;
        exportarCSV: (minScore: number) => Promise<{ success: boolean; data?: { filePath: string | null }; error?: string }>;
      };
      aion: {
        query: (prompt?: unknown) => Promise<{ success: boolean; data?: unknown; error?: string }>;
        perguntar: (prompt: string, contexto?: Record<string, unknown>) =>
          Promise<{ success: boolean; data?: { reply: string }; error?: string }>;
      };
      whatsapp: {
        disparar: (leadIds: number[]) => Promise<{ success: boolean; data?: { enviados: number; erros: number }; error?: string }>;
        listarEnvios: (empresaId?: number) => Promise<{ success: boolean; data?: Array<{ id: number; empresa_id: number; empresa_nome: string; telefone: string; mensagem: string; status: string; data_envio: string; erro?: string }>; error?: string }>;
        leadsDisponiveis: () => Promise<{ success: boolean; data?: Array<{ empresa_id: number; empresa_nome: string; telefone: string; score: number; resumo: string; ja_enviado: boolean }>; error?: string }>;
        onProgresso: (callback: (data: { current: number; total: number; enviados: number; erros: number; status: string; empresa_nome: string }) => void) => () => void;
      };
    };
  }
}

interface EmpresaItem {
  id?: number;
  nome: string;
  telefone: string | null;
  endereco: string | null;
  cidade: string;
  nota: number | null;
  site: string | null;
}

interface AuditoriaData {
  resumo: string;
  problemas: string[];
  argumentos: string[];
  objecoes_esperadas: string[];
  gancho_abertura: string;
  roteiro_video: string;
  mensagem_whatsapp: string;
}

interface ScoreItem {
  empresa_id: number;
  empresa_nome: string;
  score: number;
  resumo: string;
}

interface DiagnosticoItem {
  empresa_id: number;
  empresa_nome: string;
  tem_site: boolean;
  site_lento: boolean | null;
  tem_ssl: boolean | null;
  dominio_proprio: boolean | null;
  nota: number | null;
  qtd_reviews: number | null;
  horario_preenchido: boolean;
}

function Section({ label, text }: { label: string; text: string }) {
  const [copiado, setCopiado] = useState(false);
  return (
    <div style={{ marginBottom: 16 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 4 }}>
        <strong style={{ fontSize: 13, color: "#374151" }}>{label}</strong>
        <button
          onClick={() => {
            navigator.clipboard.writeText(text);
            setCopiado(true);
            setTimeout(() => setCopiado(false), 2000);
          }}
          style={{
            fontSize: 11,
            padding: "2px 8px",
            borderRadius: 4,
            border: "1px solid #d1d5db",
            background: copiado ? "#d1fae5" : "#fff",
            cursor: "pointer",
            color: copiado ? "#065f46" : "#374151",
          }}
        >
          {copiado ? "Copiado!" : "Copiar"}
        </button>
      </div>
      <div style={{ fontSize: 14, lineHeight: 1.5, whiteSpace: "pre-wrap", color: "#555" }}>{text}</div>
    </div>
  );
}

function SectionList({ label, items }: { label: string; items: string[] }) {
  return (
    <div style={{ marginBottom: 16 }}>
      <strong style={{ fontSize: 13, color: "#374151", display: "block", marginBottom: 4 }}>{label}</strong>
      <ul style={{ margin: 0, paddingLeft: 20, fontSize: 14, lineHeight: 1.7, color: "#555" }}>
        {items.map((item, i) => (
          <li key={i}>{item}</li>
        ))}
      </ul>
    </div>
  );
}

function Card({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div style={{ flex: 1, minWidth: 200, padding: 16, borderRadius: 8, border: "1px solid #e5e7eb", background: "#fafafa" }}>
      <div style={{ fontSize: 12, color: "#888", marginBottom: 4 }}>{label}</div>
      <div style={{ fontSize: 16, fontWeight: 700, color: "#111" }}>{value}</div>
      {sub && <div style={{ fontSize: 12, color: "#666", marginTop: 2 }}>{sub}</div>}
    </div>
  );
}

function MiniTable({ headers, rows }: { headers: string[]; rows: string[][] }) {
  return (
    <table style={{ marginTop: 8, width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
      <thead>
        <tr style={{ borderBottom: "2px solid #e5e7eb" }}>
          {headers.map((h) => (
            <th key={h} style={{ padding: "6px 8px", textAlign: "left" }}>{h}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row, i) => (
          <tr key={i} style={{ borderBottom: "1px solid #f3f4f6" }}>
            {row.map((cell, j) => (
              <td key={j} style={{ padding: "6px 8px" }}>{cell}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function traduzirMotivo(m: string): string {
  const map: Record<string, string> = {
    preco: "Preço",
    sem_interesse: "Sem interesse",
    ja_possui_fornecedor: "Já possui fornecedor",
    vai_pensar: "Vai pensar",
    sem_orcamento: "Sem orçamento",
  };
  return map[m] ?? m;
}

function StatusIcon({ ok, label }: { ok: boolean | null; label: string }) {
  if (ok === null) return <span style={{ color: "#aaa" }}>—</span>;
  if (ok) return <span title={label} style={{ color: "#16a34a" }}>✔</span>;
  return <span title={label} style={{ color: "#dc2626" }}>✘</span>;
}

function formatError(raw: unknown): string {
  const s = typeof raw === "string" ? raw : raw instanceof Error ? raw.message : String(raw);
  if (s.startsWith("Aion:")) return s;
  if (s.includes("GOOGLE_PLACES_API_KEY")) return "Chave da API Google Places não configurada. Adicione GOOGLE_PLACES_API_KEY no arquivo .env.";
  if (s.includes("PAGESPEED_API_KEY")) return "Chave da API PageSpeed não configurada. Adicione PAGESPEED_API_KEY no arquivo .env.";
  if (s.includes("AION_API_KEY") || s.includes("Aion API")) return "Erro de conexão com o motor Aion. Verifique AION_API_KEY e AION_API_URL no .env.";
  if (s.includes("fetch") || s.includes("network") || s.includes("ENOTFOUND") || s.includes("ECONNREFUSED")) return "Erro de rede. Verifique sua conexão com a internet.";
  if (s.includes("timed out") || s.includes("timeout") || s.includes("aborted")) return "A requisição excedeu o tempo limite. Tente novamente.";
  if (s.includes("429") || s.includes("Too Many Requests")) return "Limite de requisições excedido. Aguarde um momento e tente novamente.";
  if (s.includes("500") || s.includes("502") || s.includes("503")) return "O servidor está temporariamente indisponível. Tente novamente mais tarde.";
  return s || "Ocorreu um erro inesperado.";
}

export default function App() {
  const [nicho, setNicho] = useState("");
  const [cidade, setCidade] = useState("");
  const [empresas, setEmpresas] = useState<EmpresaItem[]>([]);
  const [diagnosticos, setDiagnosticos] = useState<DiagnosticoItem[]>([]);
  const [progresso, setProgresso] = useState({ current: 0, total: 0 });
  const [buscando, setBuscando] = useState(false);
  const [diagnosticando, setDiagnosticando] = useState(false);
  const [erro, setErro] = useState("");
  const [aba, setAba] = useState<"radar" | "diagnostico" | "score" | "analytics" | "aion" | "whatsapp">("radar");
  const [aionResposta, setAionResposta] = useState("");
  const [scores, setScores] = useState<ScoreItem[]>([]);
  const [calculandoScore, setCalculandoScore] = useState(false);
  const [auditoriaModal, setAuditoriaModal] = useState<{
    empresaId: number;
    empresaNome: string;
    auditoria: AuditoriaData;
  } | null>(null);
  const [resultados, setResultados] = useState<Array<{ id: number; status: string; motivo: string; data: string }>>([]);
  const [novoStatus, setNovoStatus] = useState<"fechou" | "nao_fechou">("fechou");
  const [novoMotivo, setNovoMotivo] = useState<string>("preco");
  const [gerandoAuditorias, setGerandoAuditorias] = useState(false);
  const [minScoreExport, setMinScoreExport] = useState(0);
  const [rodandoDia, setRodandoDia] = useState(false);
  const [etapaAtual, setEtapaAtual] = useState("");
  const [analyticsData, setAnalyticsData] = useState<{
    porCategoria: Array<{ categoria: string; total: number; fechou: number; taxa: number }>;
    porFaixaScore: Array<{ faixa: string; total: number; fechou: number; taxa: number }>;
    motivoMaisComum: { motivo: string; count: number } | null;
    melhorCategoria: { categoria: string; taxa: number } | null;
  } | null>(null);
  const [leadsDisponiveis, setLeadsDisponiveis] = useState<Array<{
    empresa_id: number; empresa_nome: string; telefone: string; score: number; resumo: string; ja_enviado: boolean
  }>>([]);
  const [leadsSelecionados, setLeadsSelecionados] = useState<Set<number>>(new Set());
  const [whatsappProgresso, setWhatsappProgresso] = useState<{
    current: number; total: number; enviados: number; erros: number; status: string; empresa_nome: string
  } | null>(null);
  const [historicoEnvios, setHistoricoEnvios] = useState<Array<{
    id: number; empresa_id: number; empresa_nome: string; telefone: string; mensagem: string; status: string; data_envio: string; erro?: string
  }>>([]);
  const [disparando, setDisparando] = useState(false);
  const cleanRef = useRef<(() => void) | null>(null);

  const carregarLeads = async () => {
    const res = await window.electronAPI.whatsapp.leadsDisponiveis();
    if (res.success && res.data) {
      setLeadsDisponiveis(res.data);
    }
  };

  const carregarHistorico = async (empresaId?: number) => {
    const res = await window.electronAPI.whatsapp.listarEnvios(empresaId);
    if (res.success && res.data) {
      setHistoricoEnvios(res.data);
    }
  };

  const toggleLead = (id: number) => {
    setLeadsSelecionados((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const dispararCampanha = async () => {
    if (leadsSelecionados.size === 0) return;
    setDisparando(true);
    setWhatsappProgresso(null);
    setErro("");

    const cleanup = window.electronAPI.whatsapp.onProgresso((data) => {
      setWhatsappProgresso(data);
    });

    try {
      const res = await window.electronAPI.whatsapp.disparar(Array.from(leadsSelecionados));
      if (!res.success) {
        setErro(formatError(res.error ?? "Erro ao disparar campanha"));
      } else {
        await carregarHistorico();
        await carregarLeads();
      }
    } catch (err) {
      setErro(formatError(err));
    } finally {
      setDisparando(false);
      cleanup();
      setLeadsSelecionados(new Set());
    }
  };

  const buscar = useCallback(async () => {
    if (!nicho.trim() || !cidade.trim()) return;

    setBuscando(true);
    setErro("");
    setEmpresas([]);
    setProgresso({ current: 0, total: 0 });

    const cleanupStatus = (window.electronAPI.radar as any).onStatus((data: { message: string }) => {
      setEtapaAtual(data.message);
    });
    const cleanup = window.electronAPI.radar.onProgresso((data) => {
      setProgresso({ current: data.current, total: data.total });
      setEmpresas((prev) => {
        const exists = prev.some((e) => e.nome === data.empresa.nome);
        return exists ? prev : [...prev, data.empresa];
      });
    });
    cleanRef.current = cleanup;

    try {
      const res = await window.electronAPI.radar.buscar({
        nicho: nicho.trim(),
        cidade: cidade.trim(),
        limite: 200,
      });

      if (!res.success) {
        setErro(formatError(res.error ?? "Erro desconhecido"));
      } else if (res.data?.empresas) {
        const qtd = res.data.empresas.length;
        console.log("[DEBUG] buscar: dados recebidos do invoke:", qtd, "empresas");
        setEmpresas(res.data.empresas);
        setEtapaAtual(`Busca concluída: ${qtd} empresas encontradas`);
      } else {
        console.warn("[DEBUG] buscar: res.data.empresas está undefined. res:", JSON.stringify(res).slice(0, 300));
      }
    } catch (err) {
      setErro(formatError(err));
    } finally {
      setBuscando(false);
      cleanupStatus();
      cleanup();
      cleanRef.current = null;
    }
  }, [nicho, cidade]);

  const testarAion = useCallback(async () => {
    setErro("");
    setAionResposta("Enviando…");
    const res = await window.electronAPI.aion.perguntar(
      "Faça um resumo do prospect atual em português.",
      { app: "aion-prospect", versao: "0.1.0" },
    );
    if (res.success) {
      setAionResposta(res.data!.reply);
    } else {
      setErro(formatError(res.error ?? "Erro desconhecido"));
      setAionResposta("");
    }
  }, []);

  const verAuditoria = useCallback(async (empresaId: number, empresaNome: string) => {
    setErro("");

    const [auditRes, histRes] = await Promise.all([
      window.electronAPI.auditor.gerar(empresaId),
      window.electronAPI.pipeline.listarResultados(empresaId),
    ]);

    if (auditRes.success && auditRes.data) {
      setAuditoriaModal({ empresaId, empresaNome, auditoria: auditRes.data.auditoria });
      setResultados(histRes.success && histRes.data ? histRes.data : []);
      setNovoStatus("fechou");
      setNovoMotivo("preco");
    } else {
      setErro(formatError(auditRes.error ?? "Erro ao gerar auditoria"));
    }
  }, []);

  const registrar = useCallback(async () => {
    if (!auditoriaModal) return;

    const res = await window.electronAPI.pipeline.registrarResultado({
      empresaId: auditoriaModal.empresaId,
      status: novoStatus,
      motivo: novoMotivo as "preco" | "sem_interesse" | "ja_possui_fornecedor" | "vai_pensar" | "sem_orcamento",
    });

    if (res.success && res.data) {
      setResultados((prev) => [res.data!, ...prev]);
    } else {
      setErro(formatError(res.error ?? "Erro ao registrar resultado"));
    }
  }, [auditoriaModal, novoStatus, novoMotivo]);

  const gerarAuditoriasTop = useCallback(async () => {
    setGerandoAuditorias(true);
    setErro("");
    setProgresso({ current: 0, total: 0 });

    const cleanup = window.electronAPI.auditor.onProgresso((data) => {
      setProgresso({ current: data.current, total: data.total });
    });
    cleanRef.current = cleanup;

    try {
      const res = await window.electronAPI.auditor.gerarTopN(5);
      if (!res.success) {
        setErro(formatError(res.error ?? "Erro desconhecido"));
      }
    } catch (err) {
      setErro(formatError(err));
    } finally {
      setGerandoAuditorias(false);
      cleanup();
      cleanRef.current = null;
    }
  }, []);

  const calcularScores = useCallback(async () => {
    setCalculandoScore(true);
    setErro("");
    setScores([]);
    setProgresso({ current: 0, total: 0 });

    const cleanup = window.electronAPI.score.onProgresso((data) => {
      setProgresso({ current: data.current, total: data.total });
      setScores((prev) => [...prev, data.score]);
    });
    cleanRef.current = cleanup;

    try {
      const res = await window.electronAPI.score.calcularTudo();
      if (!res.success) {
        setErro(formatError(res.error ?? "Erro desconhecido"));
      }
    } catch (err) {
      setErro(formatError(err));
    } finally {
      setCalculandoScore(false);
      cleanup();
      cleanRef.current = null;
    }
  }, []);

  const rodarDia = useCallback(async () => {
    if (!nicho.trim() || !cidade.trim()) return;
    setRodandoDia(true);
    setErro("");
    setEmpresas([]);
    setDiagnosticos([]);
    setScores([]);
    setProgresso({ current: 0, total: 0 });

    try {
      setEtapaAtual("Buscando empresas...");
      const cleanupStatus = (window.electronAPI.radar as any).onStatus((data: { message: string }) => {
        setEtapaAtual(data.message);
      });
      const cleanupRadar = window.electronAPI.radar.onProgresso((data) => {
        setProgresso({ current: data.current, total: data.total });
        setEmpresas((prev) => {
          const exists = prev.some((e) => e.nome === data.empresa.nome);
          return exists ? prev : [...prev, data.empresa];
        });
      });
      const radarRes = await window.electronAPI.radar.buscar({ nicho: nicho.trim(), cidade: cidade.trim(), limite: 200 });
      cleanupStatus();
      cleanupRadar();
      if (!radarRes.success) { setErro(formatError(radarRes.error ?? "")); setRodandoDia(false); return; }
      const ids = radarRes.data?.empresas?.map((e: EmpresaItem) => e.id).filter(Boolean) as number[] | undefined;
      if (radarRes.data?.empresas) setEmpresas(radarRes.data.empresas);
      console.log("[DEBUG] rodarDia: empresas IDs para diagnóstico/score:", ids?.length ?? 0);

      setEtapaAtual("Diagnosticando...");
      setProgresso({ current: 0, total: 0 });
      const cleanupDiag = window.electronAPI.diagnostico.onProgresso((data) => {
        setProgresso({ current: data.current, total: data.total });
        setDiagnosticos((prev) => [...prev, data.diagnostico]);
      });
      const diagRes = await window.electronAPI.diagnostico.processarPendentes(ids);
      cleanupDiag();
      if (!diagRes.success) { setErro(formatError(diagRes.error ?? "")); setRodandoDia(false); return; }

      setEtapaAtual("Calculando scores...");
      setProgresso({ current: 0, total: 0 });
      const cleanupScore = window.electronAPI.score.onProgresso((data) => {
        setProgresso({ current: data.current, total: data.total });
        setScores((prev) => [...prev, data.score]);
      });
      const scoreRes = await window.electronAPI.score.calcularTudo(ids);
      cleanupScore();
      if (!scoreRes.success) { setErro(formatError(scoreRes.error ?? "")); setRodandoDia(false); return; }

      setEtapaAtual("Gerando auditorias...");
      setProgresso({ current: 0, total: 0 });
      const cleanupAudit = window.electronAPI.auditor.onProgresso((data) => {
        setProgresso({ current: data.current, total: data.total });
      });
      const auditRes = await window.electronAPI.auditor.gerarTopN(10);
      cleanupAudit();
      if (!auditRes.success) { setErro(formatError(auditRes.error ?? "")); setRodandoDia(false); return; }

      setEtapaAtual("Pronto!");
      setAba("score");
    } catch (err) {
      setErro(formatError(err));
    } finally {
      setRodandoDia(false);
      setTimeout(() => { if (etapaAtual === "Pronto!") setEtapaAtual(""); }, 3000);
    }
  }, [nicho, cidade]);

  const diagnosticar = useCallback(async () => {
    setDiagnosticando(true);
    setErro("");
    setDiagnosticos([]);
    setProgresso({ current: 0, total: 0 });

    const cleanup = window.electronAPI.diagnostico.onProgresso((data) => {
      setProgresso({ current: data.current, total: data.total });
      setDiagnosticos((prev) => [...prev, data.diagnostico]);
    });
    cleanRef.current = cleanup;

    try {
      const res = await window.electronAPI.diagnostico.processarPendentes();
      if (!res.success) {
        setErro(formatError(res.error ?? "Erro desconhecido"));
      }
    } catch (err) {
      setErro(formatError(err));
    } finally {
      setDiagnosticando(false);
      cleanup();
      cleanRef.current = null;
    }
  }, []);

  return (
    <div style={{ fontFamily: "system-ui, sans-serif", padding: 24, maxWidth: 900 }}>
      <h1 style={{ margin: 0 }}>Aion Prospect</h1>
      <p style={{ color: "#666", marginTop: 4 }}>
        Prospecção de leads com IA — motor Aion
      </p>

      <div style={{ display: "flex", gap: 4, marginTop: 12, borderBottom: "1px solid #e5e7eb" }}>
        <button
          onClick={() => setAba("radar")}
          style={{
            padding: "6px 16px",
            border: "none",
            background: aba === "radar" ? "#2563eb" : "transparent",
            color: aba === "radar" ? "#fff" : "#555",
            borderRadius: "4px 4px 0 0",
            fontWeight: 600,
            cursor: "pointer",
          }}
        >
          Radar
        </button>
        <button
          onClick={() => setAba("diagnostico")}
          style={{
            padding: "6px 16px",
            border: "none",
            background: aba === "diagnostico" ? "#2563eb" : "transparent",
            color: aba === "diagnostico" ? "#fff" : "#555",
            borderRadius: "4px 4px 0 0",
            fontWeight: 600,
            cursor: "pointer",
          }}
        >
          Diagnóstico
        </button>
        <button
          onClick={() => setAba("score")}
          style={{
            padding: "6px 16px",
            border: "none",
            background: aba === "score" ? "#2563eb" : "transparent",
            color: aba === "score" ? "#fff" : "#555",
            borderRadius: "4px 4px 0 0",
            fontWeight: 600,
            cursor: "pointer",
          }}
        >
          Score
        </button>
        <button
          onClick={() => {
            setAba("analytics");
            window.electronAPI.pipeline.analytics().then((res) => {
              if (res.success) setAnalyticsData(res.data!);
            });
          }}
          style={{
            padding: "6px 16px",
            border: "none",
            background: aba === "analytics" ? "#2563eb" : "transparent",
            color: aba === "analytics" ? "#fff" : "#555",
            borderRadius: "4px 4px 0 0",
            fontWeight: 600,
            cursor: "pointer",
          }}
        >
          Analytics
        </button>
        <button
          onClick={() => setAba("aion")}
          style={{
            padding: "6px 16px",
            border: "none",
            background: aba === "aion" ? "#2563eb" : "transparent",
            color: aba === "aion" ? "#fff" : "#555",
            borderRadius: "4px 4px 0 0",
            fontWeight: 600,
            cursor: "pointer",
          }}
        >
          Aion
        </button>
        <button
          onClick={() => {
            setAba("whatsapp");
            carregarLeads();
          }}
          style={{
            padding: "6px 16px",
            border: "none",
            background: aba === "whatsapp" ? "#25D366" : "transparent",
            color: aba === "whatsapp" ? "#fff" : "#555",
            borderRadius: "4px 4px 0 0",
            fontWeight: 600,
            cursor: "pointer",
          }}
        >
          WhatsApp
        </button>
      </div>

      {erro && (
        <div style={{ marginTop: 12, padding: "8px 12px", background: "#fef2f2", borderRadius: 4, color: "#b91c1c" }}>
          {erro}
        </div>
      )}

      {aba === "radar" && (
        <>
          <div style={{ display: "flex", gap: 8, marginTop: 16, flexWrap: "wrap" }}>
            <input
              placeholder="Nicho (ex: restaurante, academia)"
              value={nicho}
              onChange={(e) => setNicho(e.target.value)}
              style={{ flex: 1, minWidth: 200, padding: "8px 12px", borderRadius: 4, border: "1px solid #ccc" }}
            />
            <input
              placeholder="Cidade"
              value={cidade}
              onChange={(e) => setCidade(e.target.value)}
              style={{ flex: 1, minWidth: 150, padding: "8px 12px", borderRadius: 4, border: "1px solid #ccc" }}
            />
            <button
              onClick={buscar}
              disabled={buscando || rodandoDia || !nicho.trim() || !cidade.trim()}
              style={{
                padding: "8px 20px",
                borderRadius: 4,
                border: "none",
                background: buscando || rodandoDia ? "#999" : "#2563eb",
                color: "#fff",
                fontWeight: 600,
                cursor: buscando || rodandoDia ? "default" : "pointer",
              }}
            >
              {buscando ? "Buscando..." : "Buscar"}
            </button>
            <button
              onClick={rodarDia}
              disabled={rodandoDia || buscando || !nicho.trim() || !cidade.trim()}
              style={{
                padding: "8px 20px",
                borderRadius: 4,
                border: "none",
                background: rodandoDia || buscando ? "#999" : "#dc2626",
                color: "#fff",
                fontWeight: 700,
                cursor: rodandoDia || buscando ? "default" : "pointer",
              }}
            >
              {rodandoDia ? "Executando..." : "Rodar dia"}
            </button>
          </div>

          {(progresso.total > 0 || rodandoDia) && (
            <div style={{ marginTop: 12 }}>
              {etapaAtual && <div style={{ fontSize: 13, fontWeight: 600, color: "#374151", marginBottom: 4 }}>{etapaAtual}</div>}
              <div style={{ fontSize: 13, color: "#555", marginBottom: 4 }}>
                {progresso.current} de {progresso.total}
              </div>
              <div style={{ width: "100%", height: 8, background: "#e5e7eb", borderRadius: 4, overflow: "hidden" }}>
                <div style={{
                  width: progresso.total > 0 ? `${(progresso.current / progresso.total) * 100}%` : "0%",
                  height: "100%",
                  background: rodandoDia ? "#dc2626" : "#2563eb",
                  transition: "width 0.3s",
                }} />
              </div>
            </div>
          )}

          {empresas.length > 0 && (
            <table style={{ marginTop: 16, width: "100%", borderCollapse: "collapse", fontSize: 14 }}>
              <thead>
                <tr style={{ textAlign: "left", borderBottom: "2px solid #e5e7eb" }}>
                  <th style={{ padding: "8px 6px" }}>Nome</th>
                  <th style={{ padding: "8px 6px" }}>Telefone</th>
                  <th style={{ padding: "8px 6px" }}>Endereço</th>
                  <th style={{ padding: "8px 6px" }}>Nota</th>
                </tr>
              </thead>
              <tbody>
                {empresas.map((e, i) => (
                  <tr key={i} style={{ borderBottom: "1px solid #f3f4f6" }}>
                    <td style={{ padding: "6px" }}>
                      {e.site ? <a href={e.site} target="_blank" rel="noreferrer">{e.nome}</a> : e.nome}
                    </td>
                    <td style={{ padding: "6px", color: "#555" }}>{e.telefone ?? "—"}</td>
                    <td style={{ padding: "6px", color: "#555", fontSize: 13 }}>{e.endereco ?? "—"}</td>
                    <td style={{ padding: "6px" }}>{e.nota != null ? `${e.nota}⭐` : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </>
      )}

      {aba === "score" && (
        <>
          <div style={{ marginTop: 16 }}>
            <button
              onClick={calcularScores}
              disabled={calculandoScore}
              style={{
                padding: "8px 20px",
                borderRadius: 4,
                border: "none",
                background: calculandoScore ? "#999" : "#2563eb",
                color: "#fff",
                fontWeight: 600,
                cursor: calculandoScore ? "default" : "pointer",
              }}
            >
              {calculandoScore ? "Calculando..." : "Calcular scores"}
            </button>
          </div>

          {progresso.total > 0 && (
            <div style={{ marginTop: 12 }}>
              <div style={{ fontSize: 13, color: "#555", marginBottom: 4 }}>
                {progresso.current} de {progresso.total} empresas pontuadas
              </div>
              <div style={{ width: "100%", height: 8, background: "#e5e7eb", borderRadius: 4, overflow: "hidden" }}>
                <div style={{ width: `${(progresso.current / progresso.total) * 100}%`, height: "100%", background: "#9333ea", transition: "width 0.3s" }} />
              </div>
            </div>
          )}

          <div style={{ marginTop: 12, display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
            <button
              onClick={gerarAuditoriasTop}
              disabled={gerandoAuditorias || scores.length === 0}
              style={{
                padding: "8px 20px",
                borderRadius: 4,
                border: "none",
                background: gerandoAuditorias || scores.length === 0 ? "#999" : "#7c3aed",
                color: "#fff",
                fontWeight: 600,
                cursor: gerandoAuditorias || scores.length === 0 ? "default" : "pointer",
              }}
            >
              {gerandoAuditorias ? "Gerando..." : "Gerar auditorias Top 5"}
            </button>

            <span style={{ fontSize: 13, color: "#666" }}>|</span>

            <label style={{ fontSize: 13, display: "flex", alignItems: "center", gap: 4 }}>
              Score min:
              <input
                type="number"
                min={0}
                max={100}
                value={minScoreExport}
                onChange={(e) => setMinScoreExport(Number(e.target.value))}
                style={{ width: 60, padding: "4px 8px", borderRadius: 4, border: "1px solid #ccc", fontSize: 13 }}
              />
            </label>
            <button
              onClick={async () => {
                const res = await window.electronAPI.pipeline.exportarCSV(minScoreExport);
                if (res.success) {
                  if (res.data?.filePath) {
                    setErro("");
                  } else {
                    setErro("Nenhuma empresa encontrada com esse score mínimo.");
                  }
                } else {
                  setErro(formatError(res.error ?? "Erro ao exportar"));
                }
              }}
              disabled={scores.length === 0}
              style={{
                padding: "8px 20px",
                borderRadius: 4,
                border: "none",
                background: scores.length === 0 ? "#999" : "#059669",
                color: "#fff",
                fontWeight: 600,
                cursor: scores.length === 0 ? "default" : "pointer",
              }}
            >
              Exportar CSV
            </button>
          </div>

          {scores.length > 0 && (
            <table style={{ marginTop: 16, width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
              <thead>
                <tr style={{ textAlign: "left", borderBottom: "2px solid #e5e7eb" }}>
                  <th style={{ padding: "8px 6px", width: 40 }}>#</th>
                  <th style={{ padding: "8px 6px" }}>Empresa</th>
                  <th style={{ padding: "8px 6px", textAlign: "center", width: 70 }}>Score</th>
                  <th style={{ padding: "8px 6px" }}>Resumo</th>
                  <th style={{ padding: "8px 6px", width: 100, textAlign: "center" }}>Auditoria</th>
                </tr>
              </thead>
              <tbody>
                {[...scores]
                  .sort((a, b) => b.score - a.score)
                  .map((s, i) => {
                    const cor =
                      s.score >= 70 ? "#fef2f2" :
                      s.score >= 40 ? "#fffbeb" :
                      "#f9fafb";
                    return (
                      <tr key={i} style={{ borderBottom: "1px solid #f3f4f6", background: cor }}>
                        <td style={{ padding: "6px", color: "#999", fontSize: 11 }}>{i + 1}</td>
                        <td style={{ padding: "6px", fontWeight: 500 }}>{s.empresa_nome}</td>
                        <td style={{
                          padding: "6px",
                          textAlign: "center",
                          fontWeight: 700,
                          fontSize: 15,
                          color: s.score >= 70 ? "#dc2626" : s.score >= 40 ? "#d97706" : "#6b7280",
                        }}>
                          {s.score}
                        </td>
                        <td style={{ padding: "6px", color: "#555", fontSize: 12 }}>{s.resumo}</td>
                        <td style={{ padding: "6px", textAlign: "center" }}>
                          <button
                            onClick={() => verAuditoria(s.empresa_id, s.empresa_nome)}
                            style={{
                              padding: "4px 10px",
                              fontSize: 12,
                              borderRadius: 4,
                              border: "1px solid #d1d5db",
                              background: "#fff",
                              cursor: "pointer",
                              color: "#374151",
                            }}
                          >
                            Ver
                          </button>
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          )}
        </>
      )}

      {auditoriaModal && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,0.5)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 1000,
          }}
          onClick={() => setAuditoriaModal(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              background: "#fff",
              borderRadius: 12,
              padding: 24,
              maxWidth: 680,
              width: "90%",
              maxHeight: "90vh",
              overflowY: "auto",
              position: "relative",
            }}
          >
            <button
              onClick={() => setAuditoriaModal(null)}
              style={{
                position: "absolute",
                top: 12,
                right: 16,
                border: "none",
                background: "none",
                fontSize: 20,
                cursor: "pointer",
                color: "#999",
              }}
            >
              ✕
            </button>

            <h2 style={{ marginTop: 0 }}>{auditoriaModal.empresaNome}</h2>

            <Section label="Resumo" text={auditoriaModal.auditoria.resumo} />
            <SectionList label="Problemas identificados" items={auditoriaModal.auditoria.problemas} />
            <SectionList label="Argumentos de venda" items={auditoriaModal.auditoria.argumentos} />
            <SectionList label="Objeções esperadas" items={auditoriaModal.auditoria.objecoes_esperadas} />
            <Section label="Gancho de abertura" text={auditoriaModal.auditoria.gancho_abertura} />
            <Section label="Roteiro para vídeo" text={auditoriaModal.auditoria.roteiro_video} />
            <Section label="Mensagem WhatsApp" text={auditoriaModal.auditoria.mensagem_whatsapp} />

            <hr style={{ margin: "20px 0", border: "none", borderTop: "1px solid #e5e7eb" }} />

            <strong style={{ fontSize: 14, color: "#374151" }}>Registrar resultado da prospecção</strong>

            <div style={{ marginTop: 8, display: "flex", gap: 16, flexWrap: "wrap", alignItems: "center" }}>
              <label style={{ fontSize: 13 }}>
                <input type="radio" name="status" value="fechou" checked={novoStatus === "fechou"} onChange={() => setNovoStatus("fechou")} />{" "}
                Fechou
              </label>
              <label style={{ fontSize: 13 }}>
                <input type="radio" name="status" value="nao_fechou" checked={novoStatus === "nao_fechou"} onChange={() => setNovoStatus("nao_fechou")} />{" "}
                Não fechou
              </label>

              <select
                value={novoMotivo}
                onChange={(e) => setNovoMotivo(e.target.value)}
                style={{ fontSize: 13, padding: "4px 8px", borderRadius: 4, border: "1px solid #d1d5db" }}
              >
                <option value="preco">Preço</option>
                <option value="sem_interesse">Sem interesse</option>
                <option value="ja_possui_fornecedor">Já possui fornecedor</option>
                <option value="vai_pensar">Vai pensar</option>
                <option value="sem_orcamento">Sem orçamento</option>
              </select>

              <button
                onClick={registrar}
                style={{
                  padding: "4px 14px",
                  borderRadius: 4,
                  border: "none",
                  background: "#2563eb",
                  color: "#fff",
                  fontWeight: 600,
                  fontSize: 13,
                  cursor: "pointer",
                }}
              >
                Salvar
              </button>
            </div>

            {resultados.length > 0 && (
              <div style={{ marginTop: 12 }}>
                <strong style={{ fontSize: 13, color: "#374151" }}>Histórico de resultados</strong>
                <table style={{ marginTop: 4, width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
                  <thead>
                    <tr style={{ borderBottom: "1px solid #e5e7eb" }}>
                      <th style={{ padding: "4px 6px", textAlign: "left" }}>Data</th>
                      <th style={{ padding: "4px 6px", textAlign: "left" }}>Status</th>
                      <th style={{ padding: "4px 6px", textAlign: "left" }}>Motivo</th>
                    </tr>
                  </thead>
                  <tbody>
                    {resultados.map((r) => (
                      <tr key={r.id} style={{ borderBottom: "1px solid #f3f4f6" }}>
                        <td style={{ padding: "4px 6px", color: "#666" }}>{new Date(r.data).toLocaleString("pt-BR")}</td>
                        <td style={{ padding: "4px 6px" }}>
                          <span
                            style={{
                              display: "inline-block",
                              padding: "1px 8px",
                              borderRadius: 10,
                              fontSize: 11,
                              fontWeight: 600,
                              background: r.status === "fechou" ? "#d1fae5" : "#fef2f2",
                              color: r.status === "fechou" ? "#065f46" : "#991b1b",
                            }}
                          >
                            {r.status === "fechou" ? "Fechou" : "Não fechou"}
                          </span>
                        </td>
                        <td style={{ padding: "4px 6px", color: "#555" }}>{r.motivo}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {aba === "aion" && (
        <>
          <div style={{ marginTop: 16 }}>
            <button
              onClick={testarAion}
              style={{
                padding: "8px 20px",
                borderRadius: 4,
                border: "none",
                background: "#2563eb",
                color: "#fff",
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              Testar Aion (prompt fixo)
            </button>
            <p style={{ fontSize: 12, color: "#888", marginTop: 8 }}>
              Envia "Faça um resumo do prospect atual em português."
            </p>
          </div>

          {aionResposta && (
            <div
              style={{
                marginTop: 12,
                padding: 12,
                background: "#f0fdf4",
                borderRadius: 6,
                border: "1px solid #bbf7d0",
                whiteSpace: "pre-wrap",
                fontSize: 14,
                lineHeight: 1.5,
              }}
            >
              {aionResposta}
            </div>
          )}
        </>
      )}

      {aba === "analytics" && (
        <>
          <div style={{ marginTop: 16 }}>
            <button
              onClick={() => {
                window.electronAPI.pipeline.analytics().then((res) => {
                  if (res.success) setAnalyticsData(res.data!);
                });
              }}
              style={{
                padding: "8px 20px",
                borderRadius: 4,
                border: "none",
                background: "#2563eb",
                color: "#fff",
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              Atualizar analytics
            </button>
          </div>

          {analyticsData && (
            <div style={{ marginTop: 16, display: "flex", flexDirection: "column", gap: 20 }}>
              <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
                <Card label="Melhor nicho" value={analyticsData.melhorCategoria?.categoria ?? "—"} sub={analyticsData.melhorCategoria ? `${analyticsData.melhorCategoria.taxa}% fechamento` : ""} />
                <Card label="Motivo mais comum (não fechou)" value={analyticsData.motivoMaisComum ? traduzirMotivo(analyticsData.motivoMaisComum.motivo) : "—"} sub={analyticsData.motivoMaisComum ? `${analyticsData.motivoMaisComum.count}x` : ""} />
              </div>

              <div>
                <strong style={{ fontSize: 14, color: "#374151" }}>Taxa de fechamento por nicho</strong>
                <MiniTable
                  headers={["Nicho", "Total", "Fechou", "Taxa"]}
                  rows={analyticsData.porCategoria.map((c) => [c.categoria, String(c.total), String(c.fechou), `${c.taxa}%`])}
                />
              </div>

              <div>
                <strong style={{ fontSize: 14, color: "#374151" }}>Taxa de fechamento por faixa de score</strong>
                <MiniTable
                  headers={["Faixa", "Total", "Fechou", "Taxa"]}
                  rows={analyticsData.porFaixaScore.map((f) => [f.faixa, String(f.total), String(f.fechou), `${f.taxa}%`])}
                />
              </div>
            </div>
          )}

          {!analyticsData && (
            <p style={{ marginTop: 16, color: "#888", fontSize: 14 }}>
              Nenhum dado disponível. Registre alguns resultados de prospecção primeiro.
            </p>
          )}
        </>
      )}

      {aba === "diagnostico" && (
        <>
          <div style={{ marginTop: 16 }}>
            <button
              onClick={diagnosticar}
              disabled={diagnosticando}
              style={{
                padding: "8px 20px",
                borderRadius: 4,
                border: "none",
                background: diagnosticando ? "#999" : "#2563eb",
                color: "#fff",
                fontWeight: 600,
                cursor: diagnosticando ? "default" : "pointer",
              }}
            >
              {diagnosticando ? "Diagnosticando..." : "Diagnosticar pendentes"}
            </button>
          </div>

          {progresso.total > 0 && (
            <div style={{ marginTop: 12 }}>
              <div style={{ fontSize: 13, color: "#555", marginBottom: 4 }}>
                {progresso.current} de {progresso.total} empresas diagnosticadas
              </div>
              <div style={{ width: "100%", height: 8, background: "#e5e7eb", borderRadius: 4, overflow: "hidden" }}>
                <div style={{ width: `${(progresso.current / progresso.total) * 100}%`, height: "100%", background: "#16a34a", transition: "width 0.3s" }} />
              </div>
            </div>
          )}

          {diagnosticos.length > 0 && (
            <table style={{ marginTop: 16, width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
              <thead>
                <tr style={{ textAlign: "left", borderBottom: "2px solid #e5e7eb" }}>
                  <th style={{ padding: "8px 6px" }}>Empresa</th>
                  <th style={{ padding: "8px 6px", textAlign: "center" }}>Site</th>
                  <th style={{ padding: "8px 6px", textAlign: "center" }}>SSL</th>
                  <th style={{ padding: "8px 6px", textAlign: "center" }}>Domínio próprio</th>
                  <th style={{ padding: "8px 6px", textAlign: "center" }}>Lento</th>
                  <th style={{ padding: "8px 6px", textAlign: "center" }}>Horário</th>
                  <th style={{ padding: "8px 6px", textAlign: "center" }}>Nota</th>
                </tr>
              </thead>
              <tbody>
                {diagnosticos.map((d, i) => (
                  <tr key={i} style={{ borderBottom: "1px solid #f3f4f6" }}>
                    <td style={{ padding: "6px", fontWeight: 500 }}>{d.empresa_nome}</td>
                    <td style={{ padding: "6px", textAlign: "center" }}><StatusIcon ok={d.tem_site} label={d.tem_site ? "Tem site" : "Sem site"} /></td>
                    <td style={{ padding: "6px", textAlign: "center" }}><StatusIcon ok={d.tem_ssl} label={d.tem_ssl === null ? "Não verificado" : d.tem_ssl ? "SSL ativo" : "Sem SSL"} /></td>
                    <td style={{ padding: "6px", textAlign: "center" }}><StatusIcon ok={d.dominio_proprio} label={d.dominio_proprio === null ? "N/A" : d.dominio_proprio ? "Domínio próprio" : "Rede social"} /></td>
                    <td style={{ padding: "6px", textAlign: "center" }}><StatusIcon ok={d.site_lento === null ? null : d.site_lento ? false : true} label={d.site_lento === null ? "Não verificado" : d.site_lento ? "Lento" : "Rápido"} /></td>
                    <td style={{ padding: "6px", textAlign: "center" }}><StatusIcon ok={d.horario_preenchido} label={d.horario_preenchido ? "Horário preenchido" : "Sem horário"} /></td>
                    <td style={{ padding: "6px", textAlign: "center" }}>{d.nota != null ? `${d.nota}⭐` : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </>
      )}

      {aba === "whatsapp" && (
        <>
          <div style={{ marginTop: 16, display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
            <button
              onClick={carregarLeads}
              style={{
                padding: "8px 20px",
                borderRadius: 4,
                border: "none",
                background: "#25D366",
                color: "#fff",
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              Atualizar leads
            </button>
            <button
              onClick={dispararCampanha}
              disabled={disparando || leadsSelecionados.size === 0}
              style={{
                padding: "8px 20px",
                borderRadius: 4,
                border: "none",
                background: disparando || leadsSelecionados.size === 0 ? "#999" : "#dc2626",
                color: "#fff",
                fontWeight: 700,
                cursor: disparando || leadsSelecionados.size === 0 ? "default" : "pointer",
              }}
            >
              {disparando ? "Disparando..." : `Disparar (${leadsSelecionados.size})`}
            </button>
            <button
              onClick={() => carregarHistorico()}
              style={{
                padding: "8px 20px",
                borderRadius: 4,
                border: "1px solid #d1d5db",
                background: "#fff",
                color: "#374151",
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              Histórico geral
            </button>
            <span style={{ fontSize: 13, color: "#888" }}>
              {leadsDisponiveis.filter((l) => !l.ja_enviado).length} leads não enviados
            </span>
          </div>

          {whatsappProgresso && (
            <div style={{ marginTop: 12, padding: 12, background: "#f0fdf4", borderRadius: 6, border: "1px solid #bbf7d0" }}>
              <div style={{ fontSize: 13, fontWeight: 600, color: "#374151", marginBottom: 4 }}>
                {whatsappProgresso.status}
              </div>
              <div style={{ fontSize: 13, color: "#555", marginBottom: 4 }}>
                {whatsappProgresso.enviados} enviados · {whatsappProgresso.erros} erros · {whatsappProgresso.current} de {whatsappProgresso.total}
              </div>
              <div style={{ width: "100%", height: 8, background: "#e5e7eb", borderRadius: 4, overflow: "hidden" }}>
                <div style={{
                  width: `${(whatsappProgresso.current / whatsappProgresso.total) * 100}%`,
                  height: "100%",
                  background: "#25D366",
                  transition: "width 0.3s",
                }} />
              </div>
            </div>
          )}

          {!disparando && leadsDisponiveis.length > 0 && (
            <table style={{ marginTop: 16, width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
              <thead>
                <tr style={{ textAlign: "left", borderBottom: "2px solid #e5e7eb" }}>
                  <th style={{ padding: "8px 6px", width: 36 }}></th>
                  <th style={{ padding: "8px 6px" }}>Empresa</th>
                  <th style={{ padding: "8px 6px" }}>Telefone</th>
                  <th style={{ padding: "8px 6px", textAlign: "center", width: 50 }}>Score</th>
                  <th style={{ padding: "8px 6px" }}>Resumo</th>
                </tr>
              </thead>
              <tbody>
                {leadsDisponiveis.map((lead) => (
                  <tr key={lead.empresa_id} style={{
                    borderBottom: "1px solid #f3f4f6",
                    background: lead.ja_enviado ? "#f9fafb" : "#fff",
                    opacity: lead.ja_enviado ? 0.6 : 1,
                  }}>
                    <td style={{ padding: "6px", textAlign: "center" }}>
                      <input
                        type="checkbox"
                        checked={leadsSelecionados.has(lead.empresa_id)}
                        onChange={() => toggleLead(lead.empresa_id)}
                        disabled={lead.ja_enviado}
                      />
                    </td>
                    <td style={{ padding: "6px", fontWeight: lead.ja_enviado ? 400 : 500 }}>
                      {lead.empresa_nome}
                      {lead.ja_enviado && <span style={{ fontSize: 11, color: "#888", marginLeft: 6 }}>(já enviado)</span>}
                    </td>
                    <td style={{ padding: "6px", color: "#555" }}>{lead.telefone}</td>
                    <td style={{ padding: "6px", textAlign: "center", fontWeight: 700, color: lead.score >= 70 ? "#dc2626" : lead.score >= 40 ? "#d97706" : "#6b7280" }}>
                      {lead.score}
                    </td>
                    <td style={{ padding: "6px", color: "#555", fontSize: 12 }}>{lead.resumo}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {!disparando && leadsDisponiveis.length === 0 && (
            <p style={{ marginTop: 16, color: "#888", fontSize: 14 }}>
              Nenhum lead disponível. Execute o pipeline completo (Radar → Diagnóstico → Score → Auditoria) primeiro.
            </p>
          )}

          {!disparando && historicoEnvios.length > 0 && (
            <div style={{ marginTop: 24 }}>
              <strong style={{ fontSize: 14, color: "#374151" }}>Histórico de envios</strong>
              <table style={{ marginTop: 8, width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
                <thead>
                  <tr style={{ borderBottom: "2px solid #e5e7eb" }}>
                    <th style={{ padding: "6px 8px", textAlign: "left" }}>Data</th>
                    <th style={{ padding: "6px 8px", textAlign: "left" }}>Empresa</th>
                    <th style={{ padding: "6px 8px", textAlign: "left" }}>Telefone</th>
                    <th style={{ padding: "6px 8px", textAlign: "left" }}>Status</th>
                    <th style={{ padding: "6px 8px", textAlign: "left" }}>Erro</th>
                  </tr>
                </thead>
                <tbody>
                  {historicoEnvios.slice(0, 50).map((e) => (
                    <tr key={e.id} style={{ borderBottom: "1px solid #f3f4f6" }}>
                      <td style={{ padding: "4px 8px", color: "#666" }}>{new Date(e.data_envio).toLocaleString("pt-BR")}</td>
                      <td style={{ padding: "4px 8px" }}>{e.empresa_nome}</td>
                      <td style={{ padding: "4px 8px", color: "#555" }}>{e.telefone}</td>
                      <td style={{ padding: "4px 8px" }}>
                        <span style={{
                          display: "inline-block",
                          padding: "1px 8px",
                          borderRadius: 10,
                          fontSize: 11,
                          fontWeight: 600,
                          background: e.status === "enviado" ? "#d1fae5" : "#fef2f2",
                          color: e.status === "enviado" ? "#065f46" : "#991b1b",
                        }}>
                          {e.status === "enviado" ? "Enviado" : "Erro"}
                        </span>
                      </td>
                      <td style={{ padding: "4px 8px", color: "#b91c1c", fontSize: 11, maxWidth: 200, overflow: "hidden", textOverflow: "ellipsis" }}>
                        {e.erro ?? "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
}
