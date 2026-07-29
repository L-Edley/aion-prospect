import { getDb } from "../storage/index.js";

export interface RegistrarParams {
  empresaId: number;
  status: "fechou" | "nao_fechou";
  motivo:
    | "preco"
    | "sem_interesse"
    | "ja_possui_fornecedor"
    | "vai_pensar"
    | "sem_orcamento";
}

export interface ResultadoRow {
  id: number;
  empresa_id: number;
  status: string;
  motivo: string;
  data: string;
}

export function registrarResultado(params: RegistrarParams): ResultadoRow {
  const db = getDb();
  const data = new Date().toISOString();

  const result = db
    .prepare(
      `INSERT INTO resultados (empresa_id, status, motivo, data)
       VALUES (?, ?, ?, ?)`,
    )
    .run(params.empresaId, params.status, params.motivo, data);

  return {
    id: result.lastInsertRowid as number,
    empresa_id: params.empresaId,
    status: params.status,
    motivo: params.motivo,
    data,
  };
}

export function listarResultados(empresaId: number): ResultadoRow[] {
  const db = getDb();
  return db
    .prepare(
      `SELECT *
       FROM resultados
       WHERE empresa_id = ?
       ORDER BY data DESC`,
    )
    .all(empresaId) as ResultadoRow[];
}
