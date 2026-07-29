import { dialog } from "electron";
import { writeFileSync } from "node:fs";
import { getDb } from "../storage/index.js";

interface CsvRow {
  nome: string;
  telefone: string | null;
  site: string | null;
  score: number | null;
  resumo: string | null;
  gancho_abertura: string | null;
  mensagem_whatsapp: string | null;
}

function escapeCsv(val: string | null): string {
  if (val == null) return "";
  const str = String(val);
  if (str.includes(",") || str.includes('"') || str.includes("\n") || str.includes("\r")) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export async function exportarCSV(minScore: number): Promise<string | null> {
  const db = getDb();

  const rows = db
    .prepare(
      `SELECT e.nome, e.telefone, e.site,
              s.score, s.resumo,
              a.json_completo
       FROM empresas e
       JOIN scores s ON s.empresa_id = e.id
       LEFT JOIN auditorias a ON a.empresa_id = e.id
       WHERE s.score >= ?
       ORDER BY s.score DESC`,
    )
    .all(minScore) as Array<{
    nome: string;
    telefone: string | null;
    site: string | null;
    score: number;
    resumo: string;
    json_completo: string | null;
  }>;

  if (rows.length === 0) return null;

  const { filePath, canceled } = await dialog.showSaveDialog({
    title: "Exportar leads — CSV",
    defaultPath: `leads-score${minScore}.csv`,
    filters: [{ name: "CSV", extensions: ["csv"] }],
  });

  if (canceled || !filePath) return null;

  const header = ["nome", "telefone", "site", "score", "resumo", "gancho_abertura", "mensagem_whatsapp"];

  const lines: string[] = [];
  lines.push(header.map(escapeCsv).join(","));

  for (const row of rows) {
    let gancho = "";
    let whatsapp = "";

    if (row.json_completo) {
      try {
        const parsed = JSON.parse(row.json_completo);
        gancho = parsed.gancho_abertura ?? "";
        whatsapp = parsed.mensagem_whatsapp ?? "";
      } catch {
        // keep empty
      }
    }

    lines.push(
      [
        row.nome,
        row.telefone,
        row.site,
        row.score != null ? String(row.score) : "",
        row.resumo,
        gancho,
        whatsapp,
      ]
        .map(escapeCsv)
        .join(","),
    );
  }

  const bom = "\uFEFF";
  writeFileSync(filePath, bom + lines.join("\r\n"), "utf-8");

  return filePath;
}
