import { WebContents } from "electron";
import { getDb } from "../storage/index.js";
import { perguntarAion } from "../aion/index.js";
import { waitForSlot } from "../rate-limiter.js";

export interface Auditoria {
  resumo: string;
  problemas: string[];
  argumentos: string[];
  objecoes_esperadas: string[];
  gancho_abertura: string;
  roteiro_video: string;
  mensagem_whatsapp: string;
}

export interface AuditoriaResult {
  empresa_id: number;
  empresa_nome: string;
  auditoria: Auditoria;
  data_geracao: string;
}

interface EmpresaFull {
  id: number;
  nome: string;
  telefone: string | null;
  endereco: string | null;
  cidade: string;
  site: string | null;
  categoria: string | null;
  nota: number | null;
  qtd_reviews: number | null;
  tem_site: number | null;
  site_lento: number | null;
  tem_ssl: number | null;
  dominio_proprio: number | null;
  horario_preenchido: number | null;
  score: number | null;
  resumo_score: string | null;
}

function getEmpresaFull(empresaId: number): EmpresaFull | null {
  const db = getDb();
  const row = db
    .prepare(
      `SELECT e.*, d.tem_site, d.site_lento, d.tem_ssl, d.dominio_proprio,
              d.horario_preenchido, s.score, s.resumo AS resumo_score
       FROM empresas e
       LEFT JOIN diagnosticos d ON d.empresa_id = e.id
       LEFT JOIN scores s ON s.empresa_id = e.id
       WHERE e.id = ?`,
    )
    .get(empresaId) as Record<string, unknown> | undefined;
  if (!row) return null;
  return row as unknown as EmpresaFull;
}

function extrairJson(texto: string): Auditoria {
  try {
    const jsonMatch = texto.match(/\{[\s\S]*\}/);
    const raw = jsonMatch ? JSON.parse(jsonMatch[0]) : JSON.parse(texto);
    return {
      resumo: String(raw.resumo ?? ""),
      problemas: Array.isArray(raw.problemas) ? raw.problemas.map(String) : [],
      argumentos: Array.isArray(raw.argumentos) ? raw.argumentos.map(String) : [],
      objecoes_esperadas: Array.isArray(raw.objecoes_esperadas) ? raw.objecoes_esperadas.map(String) : [],
      gancho_abertura: String(raw.gancho_abertura ?? ""),
      roteiro_video: String(raw.roteiro_video ?? ""),
      mensagem_whatsapp: String(raw.mensagem_whatsapp ?? ""),
    };
  } catch (err) {
    console.error("[auditor] Erro ao extrair JSON da resposta Aion:", err, "texto recebido:", texto.slice(0, 200));
    return {
      resumo: "Erro ao processar resposta da IA. Tente novamente mais tarde.",
      problemas: [],
      argumentos: [],
      objecoes_esperadas: [],
      gancho_abertura: "",
      roteiro_video: "",
      mensagem_whatsapp: "",
    };
  }
}

export async function gerar(empresaId: number): Promise<AuditoriaResult> {
  const empresa = getEmpresaFull(empresaId);
  if (!empresa) throw new Error(`Empresa ${empresaId} não encontrada`);

  const contexto = {
    nome: empresa.nome,
    telefone: empresa.telefone,
    endereco: empresa.endereco,
    cidade: empresa.cidade,
    categoria: empresa.categoria,
    site: empresa.site,
    nota: empresa.nota,
    reviews: empresa.qtd_reviews,
    tem_site: !!empresa.tem_site,
    site_lento: empresa.site_lento === 1,
    tem_ssl: empresa.tem_ssl === 1,
    dominio_proprio: empresa.dominio_proprio === 1,
    horario_preenchido: empresa.horario_preenchido === 1,
    score: empresa.score,
  };

  const prompt = `Gere uma auditoria comercial EM JSON (SEM markdown, apenas JSON válido) para a empresa abaixo:

Empresa: ${empresa.nome}
Cidade: ${empresa.cidade}
Categoria: ${empresa.categoria ?? "N/A"}
Nota Google: ${empresa.nota ?? "N/A"} (${empresa.qtd_reviews ?? 0} reviews)
Site: ${empresa.site ?? "nenhum"}
Tem site próprio: ${contexto.tem_site ? "sim" : "não"}
Site lento: ${contexto.site_lento ? "sim" : "não"}
Tem SSL: ${contexto.tem_ssl ? "sim" : "não"}
Domínio próprio: ${contexto.dominio_proprio ? "sim" : "não"}
Score prospecção: ${empresa.score ?? "N/A"}/100

Formato EXATO do JSON:
{
  "resumo": "resumo de vendas de 3-4 linhas sobre a empresa",
  "problemas": ["problema 1", "problema 2", "problema 3"],
  "argumentos": ["argumento de venda 1", "argumento de venda 2", "argumento de venda 3"],
  "objecoes_esperadas": ["objeção 1 e como contornar", "objeção 2 e como contornar"],
  "gancho_abertura": "frase de abertura para contato",
  "roteiro_video": "roteiro curto para video de prospecção (4-6 linhas)",
  "mensagem_whatsapp": "mensagem pronta para whatsapp (tom profissional, 3 parágrafos curtos)"
}`;

  await waitForSlot("aion", 1000);
  const reply = await perguntarAion(prompt, { modulo: "auditor", empresa_id: empresaId });
  const auditoria = extrairJson(reply);
  const data_geracao = new Date().toISOString();

  const db = getDb();
  db.prepare(
    `INSERT INTO auditorias (empresa_id, json_completo, data_geracao)
     VALUES (?, ?, ?)
     ON CONFLICT(empresa_id) DO UPDATE SET json_completo = excluded.json_completo, data_geracao = excluded.data_geracao`,
  ).run(empresaId, JSON.stringify(auditoria), data_geracao);

  return { empresa_id: empresaId, empresa_nome: empresa.nome, auditoria, data_geracao };
}

export async function gerarTopN(
  n: number,
  sender: WebContents,
): Promise<AuditoriaResult[]> {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT s.empresa_id, e.nome AS empresa_nome
       FROM scores s
       JOIN empresas e ON e.id = s.empresa_id
       LEFT JOIN auditorias a ON a.empresa_id = s.empresa_id
       WHERE a.id IS NULL
       ORDER BY s.score DESC
       LIMIT ?`,
    )
    .all(n) as Array<{ empresa_id: number; empresa_nome: string }>;

  const total = rows.length;
  const resultados: AuditoriaResult[] = [];
  let erros = 0;

  console.log(`[auditor] ${total} auditorias pendentes`);

  for (let i = 0; i < rows.length; i++) {
    try {
      const result = await gerar(rows[i].empresa_id);
      resultados.push(result);
      sender.send("auditor:progresso", {
        current: i + 1,
        total,
        auditoria: result,
      });
    } catch (err) {
      erros++;
      console.error(`[auditor] Erro ao gerar auditoria para empresa #${rows[i].empresa_id} (${rows[i].empresa_nome}):`, err instanceof Error ? err.message : String(err));
      sender.send("auditor:progresso", {
        current: i + 1,
        total,
        auditoria: {
          empresa_id: rows[i].empresa_id,
          empresa_nome: rows[i].empresa_nome,
          auditoria: {
            resumo: "Erro ao gerar auditoria. A empresa será pulada.",
            problemas: [],
            argumentos: [],
            objecoes_esperadas: [],
            gancho_abertura: "",
            roteiro_video: "",
            mensagem_whatsapp: "",
          },
          data_geracao: new Date().toISOString(),
        },
      });
    }
  }

  console.log(`[auditor] Concluído: ${resultados.length} com sucesso, ${erros} com erro`);
  return resultados;
}

export async function auditorVerificar(params?: unknown) {
  return { message: "auditor: verificação concluída", params };
}
