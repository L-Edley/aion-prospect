import { getDb } from "../storage/index.js";

export interface AnalyticsCategoria {
  categoria: string;
  total: number;
  fechou: number;
  taxa: number;
}

export interface AnalyticsFaixaScore {
  faixa: string;
  total: number;
  fechou: number;
  taxa: number;
}

export interface AnalyticsData {
  porCategoria: AnalyticsCategoria[];
  porFaixaScore: AnalyticsFaixaScore[];
  motivoMaisComum: { motivo: string; count: number } | null;
  melhorCategoria: { categoria: string; taxa: number } | null;
}

export function analytics(): AnalyticsData {
  const db = getDb();

  const porCategoria = db
    .prepare(
      `SELECT e.categoria,
              COUNT(DISTINCT e.id) AS total,
              SUM(CASE WHEN r.status = 'fechou' THEN 1 ELSE 0 END) AS fechou
       FROM empresas e
       JOIN resultados r ON r.empresa_id = e.id
       WHERE e.categoria IS NOT NULL
       GROUP BY e.categoria
       ORDER BY total DESC`,
    )
    .all() as Array<{ categoria: string; total: number; fechou: number }>;

  const categorias = porCategoria.map((c) => ({
    categoria: c.categoria,
    total: Number(c.total),
    fechou: Number(c.fechou),
    taxa: c.total > 0 ? Number(((c.fechou / c.total) * 100).toFixed(1)) : 0,
  }));

  const faixas = db
    .prepare(
      `SELECT CASE
                WHEN s.score >= 70 THEN '70-100 (Alto)'
                WHEN s.score >= 40 THEN '40-69 (Médio)'
                ELSE '0-39 (Baixo)'
              END AS faixa,
              COUNT(DISTINCT s.empresa_id) AS total,
              SUM(CASE WHEN r.status = 'fechou' THEN 1 ELSE 0 END) AS fechou
       FROM scores s
       JOIN resultados r ON r.empresa_id = s.empresa_id
       GROUP BY faixa
       ORDER BY faixa`,
    )
    .all() as Array<{ faixa: string; total: number; fechou: number }>;

  const porFaixaScore = faixas.map((f) => ({
    faixa: f.faixa,
    total: Number(f.total),
    fechou: Number(f.fechou),
    taxa: f.total > 0 ? Number(((f.fechou / f.total) * 100).toFixed(1)) : 0,
  }));

  const motivoRow = db
    .prepare(
      `SELECT r.motivo, COUNT(*) AS count
       FROM resultados r
       WHERE r.status = 'nao_fechou'
       GROUP BY r.motivo
       ORDER BY count DESC
       LIMIT 1`,
    )
    .get() as { motivo: string; count: number } | undefined;

  const motivoMaisComum = motivoRow
    ? { motivo: motivoRow.motivo, count: motivoRow.count }
    : null;

  const melhor = categorias.length > 0
    ? [...categorias].sort((a, b) => b.taxa - a.taxa)[0]
    : null;

  return {
    porCategoria: categorias,
    porFaixaScore,
    motivoMaisComum,
    melhorCategoria: melhor ? { categoria: melhor.categoria, taxa: melhor.taxa } : null,
  };
}
