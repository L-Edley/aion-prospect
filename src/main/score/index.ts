import { WebContents } from "electron";
import { getDb } from "../storage/index.js";
import { perguntarAion } from "../aion/index.js";

interface DiagnosticoRow {
  empresa_id: number;
  empresa_nome: string;
  tem_site: number;
  site_lento: number | null;
  tem_ssl: number | null;
  dominio_proprio: number | null;
  nota: number | null;
  qtd_reviews: number | null;
}

export interface ScoreResult {
  empresa_id: number;
  empresa_nome: string;
  score: number;
  resumo: string;
  data_calculo: string;
}

export interface ScoreProgresso {
  current: number;
  total: number;
  score: ScoreResult;
}

function calcularScore(d: DiagnosticoRow): number {
  let s = 0;

  if (!d.tem_site) s += 40;
  if (d.site_lento) s += 20;
  if (d.nota != null && d.nota >= 4.5 && d.qtd_reviews != null && d.qtd_reviews >= 50) s += 15;
  if (d.tem_ssl != null && !d.tem_ssl) s += 10;
  if (d.dominio_proprio != null && !d.dominio_proprio) s += 10;

  if (d.site_lento === 0 && d.tem_ssl && d.dominio_proprio) s = Math.max(0, s - 30);

  return Math.max(0, Math.min(100, s));
}

function resumoFallback(score: number): string {
  if (score >= 70) return `Score ${score}/100 — Lead quente — carência digital detectada, boa oportunidade de prospecção.`;
  if (score >= 40) return `Score ${score}/100 — Lead morno — pontos de melhoria identificados, vale contato.`;
  return `Score ${score}/100 — Lead frio — já possui presença digital boa, oportunidade menor.`;
}

export async function calcular(
  sender: WebContents,
  empresaIds?: number[],
): Promise<{ total: number }> {
  const db = getDb();

  let sql = `SELECT d.empresa_id, e.nome AS empresa_nome,
                    d.tem_site, d.site_lento, d.tem_ssl, d.dominio_proprio,
                    e.nota, e.quantidade_reviews AS qtd_reviews
             FROM diagnosticos d
             JOIN empresas e ON e.id = d.empresa_id
             LEFT JOIN scores s ON s.empresa_id = d.empresa_id
             WHERE s.id IS NULL`;
  const params: unknown[] = [];
  if (empresaIds && empresaIds.length > 0) {
    sql += ` AND d.empresa_id IN (${empresaIds.map(() => "?").join(",")})`;
    params.push(...empresaIds);
  }

  const rows = db.prepare(sql).all(...params) as DiagnosticoRow[];

  const total = rows.length;
  let processados = 0;
  let errosAion = 0;

  console.log(`[score] ${total} empresas pendentes de score`);

  for (const row of rows) {
    const score = calcularScore(row);
    let resumo = resumoFallback(score);

    try {
      const prompt = `Resuma em 2 linhas por que um lead de vendas deve prospectar esta empresa, com base nestes dados:
- Tem site próprio: ${row.tem_site ? "sim" : "não"}
- Site lento: ${row.site_lento === null ? "não verificado" : row.site_lento ? "sim" : "não"}
- Tem SSL: ${row.tem_ssl === null ? "não verificado" : row.tem_ssl ? "sim" : "não"}
- Domínio próprio: ${row.dominio_proprio === null ? "não verificado" : row.dominio_proprio ? "sim" : "não"}
- Nota Google: ${row.nota ?? "N/A"}
- Total de reviews: ${row.qtd_reviews ?? "N/A"}
- Score calculado: ${score}/100
Empresa: ${row.empresa_nome}`;

      const reply = await perguntarAion(prompt, {
        modulo: "score",
        empresa_id: row.empresa_id,
      });
      resumo = reply;
    } catch (err) {
      errosAion++;
      console.error(`[score] Aion falhou para #${row.empresa_id} (${row.empresa_nome}):`, err instanceof Error ? err.message : String(err));
    }

    const data_calculo = new Date().toISOString();

    db.prepare(
      `INSERT INTO scores (empresa_id, score, resumo, data_calculo)
       VALUES (?, ?, ?, ?)`,
    ).run(row.empresa_id, score, resumo, data_calculo);

    processados++;

    const result: ScoreResult = {
      empresa_id: row.empresa_id,
      empresa_nome: row.empresa_nome,
      score,
      resumo,
      data_calculo,
    };

    sender.send("score:progresso", {
      current: processados,
      total,
      score: result,
    });
  }

  console.log(`[score] Concluído: ${processados - errosAion} com sucesso, ${errosAion} com erro no Aion (fallback usado)`);
  return { total: processados };
}

export async function scoreCalcular(params?: unknown) {
  return { message: "score: pontuação calculada", params };
}
