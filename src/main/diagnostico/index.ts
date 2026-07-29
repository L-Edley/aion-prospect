import { WebContents } from "electron";
import { getDb } from "../storage/index.js";
import { checkDominioProprio, checkSSL, extrairDominio } from "./checks.js";
import { checkPageSpeed } from "./page-speed.js";
import { waitForSlot } from "../rate-limiter.js";
import type { DiagnosticoResult } from "./types.js";

const CONCORRENCIA = 5;

function bool(v: boolean | null): number | null {
  return v === null ? null : v ? 1 : 0
}

const TEMPO_MAXIMO_POR_EMPRESA_MS = 60_000;

async function processarUma(
  row: Record<string, unknown>,
): Promise<DiagnosticoResult> {
  const empresaId = row.id as number;
  const site = (row.site as string) ?? null;
  const nome = row.nome as string;

  console.log(`[diagnostico] Processando #${empresaId} (${nome})...`);

  const tem_site = !!site && site.trim().length > 0;
  let site_lento: boolean | null = null;
  let tem_ssl: boolean | null = null;
  let dominio_proprio: boolean | null = null;

  if (tem_site && site) {
    dominio_proprio = checkDominioProprio(site);
    const dominio = extrairDominio(site);
    if (dominio && dominio_proprio) {
      const baseUrl = `https://${dominio}`;
      await waitForSlot("pagespeed", 500);
      const [sslOk, pss] = await Promise.allSettled([
        checkSSL(site),
        checkPageSpeed(baseUrl),
      ]);
      tem_ssl = sslOk.status === "fulfilled" ? sslOk.value : null;
      const pssVal = pss.status === "fulfilled" ? pss.value : null;
      if (pssVal !== null) site_lento = pssVal < 0.5;
    }
  }

  console.log(`[diagnostico] OK #${empresaId} (${nome}) — tem_site=${tem_site} ssl=${tem_ssl} lento=${site_lento}`);
  return {
    empresa_id: empresaId,
    empresa_nome: nome,
    tem_site, site_lento, tem_ssl, dominio_proprio,
    nota: (row.nota as number) ?? null,
    qtd_reviews: (row.quantidade_reviews as number) ?? null,
    horario_preenchido: !!((row.horario as string) ?? null) && (row.horario as string).trim().length > 0,
    data_diagnostico: new Date().toISOString(),
  };
}

async function processarUmaComTimeout(row: Record<string, unknown>): Promise<DiagnosticoResult> {
  const nome = (row.nome as string) ?? "?"
  let timer: ReturnType<typeof setTimeout> | undefined

  const timeoutPromise = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () => reject(new Error(`Timeout ao processar "${nome}" (${TEMPO_MAXIMO_POR_EMPRESA_MS}ms)`)),
      TEMPO_MAXIMO_POR_EMPRESA_MS,
    )
  })

  try {
    const result = await Promise.race([processarUma(row), timeoutPromise])
    return result
  } finally {
    clearTimeout(timer)
  }
}

export async function processarPendentes(
  sender: WebContents,
  empresaIds?: number[],
): Promise<{ total: number }> {
  const db = getDb();

  let sql = `SELECT e.* FROM empresas e
             LEFT JOIN diagnosticos d ON d.empresa_id = e.id
             WHERE d.id IS NULL`;
  const params: unknown[] = [];
  if (empresaIds && empresaIds.length > 0) {
    sql += ` AND e.id IN (${empresaIds.map(() => "?").join(",")})`;
    params.push(...empresaIds);
  }

  const empresas = db.prepare(sql).all(...params) as Array<Record<string, unknown>>;

  const total = empresas.length;
  console.log(`[diagnostico] ${total} empresas pendentes de diagnóstico`);
  let processados = 0;

  for (let i = 0; i < total; i += CONCORRENCIA) {
    const lote = empresas.slice(i, i + CONCORRENCIA);

    const resultados = await Promise.allSettled(
      lote.map((row) => processarUmaComTimeout(row)),
    );

    const insert = db.prepare(
      `INSERT INTO diagnosticos
       (empresa_id, tem_site, site_lento, tem_ssl, dominio_proprio,
        nota, qtd_reviews, horario_preenchido, data_diagnostico)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );

    const insertMany = db.transaction((rows: DiagnosticoResult[]) => {
      for (const d of rows) {
        insert.run(
          d.empresa_id, bool(d.tem_site), bool(d.site_lento), bool(d.tem_ssl), bool(d.dominio_proprio),
          d.nota, d.qtd_reviews, bool(d.horario_preenchido), d.data_diagnostico,
        );
      }
    });

    const loteValidos: DiagnosticoResult[] = [];

    for (let j = 0; j < resultados.length; j++) {
      const r = resultados[j];
      const nome = (lote[j].nome as string) ?? "?";

      if (r.status === "fulfilled") {
        loteValidos.push(r.value);
      } else {
        console.error(`[diagnostico] Erro ao processar ${nome}:`, r.reason);
        loteValidos.push({
          empresa_id: lote[j].id as number,
          empresa_nome: nome,
          tem_site: false, site_lento: null, tem_ssl: null,
          dominio_proprio: null, nota: null, qtd_reviews: null,
          horario_preenchido: false,
          data_diagnostico: new Date().toISOString(),
        });
      }
    }

    insertMany(loteValidos);

    for (const d of loteValidos) {
      processados++;
      sender.send("diagnostico:progresso", { current: processados, total, diagnostico: d });
    }
  }

  return { total: processados };
}

export async function diagnosticoAnalisar(params?: unknown) {
  return { message: "diagnostico: análise SWOT concluída", params };
}
