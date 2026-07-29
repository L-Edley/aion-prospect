import Database from "better-sqlite3";
import { join } from "node:path";
import { app } from "electron";
import type { Empresa } from "../radar/types.js";

let _db: Database.Database | null = null;

function dbPath() {
  const userDataPath = app.getPath("userData");
  return join(userDataPath, "aion-prospect.db");
}

export function getDb(): Database.Database {
  if (_db) return _db;
  _db = new Database(dbPath());
  _db.pragma("journal_mode = WAL");
  migrate(_db);
  return _db;
}

function migrate(db: Database.Database) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS empresas (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nome TEXT NOT NULL,
      telefone TEXT,
      endereco TEXT,
      cidade TEXT NOT NULL,
      categoria TEXT,
      site TEXT,
      nota REAL,
      quantidade_reviews INTEGER,
      latitude REAL,
      longitude REAL,
      place_id TEXT NOT NULL UNIQUE,
      horario TEXT,
      data_coleta TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS empresas_historico (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      empresa_id INTEGER NOT NULL REFERENCES empresas(id),
      data TEXT NOT NULL,
      nota REAL,
      quantidade_reviews INTEGER
    );

    CREATE TABLE IF NOT EXISTS diagnosticos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      empresa_id INTEGER NOT NULL UNIQUE REFERENCES empresas(id),
      tem_site INTEGER NOT NULL,
      site_lento INTEGER,
      tem_ssl INTEGER,
      dominio_proprio INTEGER,
      nota REAL,
      qtd_reviews INTEGER,
      horario_preenchido INTEGER NOT NULL DEFAULT 0,
      data_diagnostico TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS resultados (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      empresa_id INTEGER NOT NULL REFERENCES empresas(id),
      status TEXT NOT NULL CHECK(status IN ('fechou','nao_fechou')),
      motivo TEXT NOT NULL CHECK(motivo IN ('preco','sem_interesse','ja_possui_fornecedor','vai_pensar','sem_orcamento')),
      data TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS auditorias (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      empresa_id INTEGER NOT NULL UNIQUE REFERENCES empresas(id),
      json_completo TEXT NOT NULL,
      data_geracao TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS scores (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      empresa_id INTEGER NOT NULL UNIQUE REFERENCES empresas(id),
      score INTEGER NOT NULL,
      resumo TEXT NOT NULL,
      data_calculo TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_empresas_place_id ON empresas(place_id);
    CREATE INDEX IF NOT EXISTS idx_empresas_cidade ON empresas(cidade);
    CREATE INDEX IF NOT EXISTS idx_historico_empresa ON empresas_historico(empresa_id);
    CREATE INDEX IF NOT EXISTS idx_diagnosticos_empresa ON diagnosticos(empresa_id);
    CREATE INDEX IF NOT EXISTS idx_scores_empresa ON scores(empresa_id);
    CREATE INDEX IF NOT EXISTS idx_scores_score ON scores(score DESC);
    CREATE INDEX IF NOT EXISTS idx_auditorias_empresa ON auditorias(empresa_id);
    CREATE INDEX IF NOT EXISTS idx_resultados_empresa ON resultados(empresa_id);

    CREATE TABLE IF NOT EXISTS envios_whatsapp (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      empresa_id INTEGER NOT NULL REFERENCES empresas(id),
      telefone TEXT NOT NULL,
      mensagem TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('enviado','erro')),
      data_envio TEXT NOT NULL,
      erro TEXT
    );

    CREATE INDEX IF NOT EXISTS idx_envios_empresa ON envios_whatsapp(empresa_id);
    CREATE INDEX IF NOT EXISTS idx_envios_data ON envios_whatsapp(data_envio);
  `);
}

export function getEmpresaByPlaceId(placeId: string): Empresa | undefined {
  const db = getDb();
  const row = db
    .prepare("SELECT * FROM empresas WHERE place_id = ?")
    .get(placeId) as Record<string, unknown> | undefined;
  if (!row) return undefined;
  return rowToEmpresa(row);
}

export function saveEmpresa(empresa: Empresa): Empresa {
  const db = getDb();
  const existing = getEmpresaByPlaceId(empresa.place_id);

  if (existing) {
    if (empresa.nota !== existing.nota || empresa.quantidade_reviews !== existing.quantidade_reviews) {
      db.prepare(
        "INSERT INTO empresas_historico (empresa_id, data, nota, quantidade_reviews) VALUES (?, ?, ?, ?)",
      ).run(existing.id, empresa.data_coleta, empresa.nota, empresa.quantidade_reviews);
    }

    db.prepare(`
      UPDATE empresas
      SET nome = ?, telefone = ?, endereco = ?, cidade = ?, categoria = ?,
          site = ?, nota = ?, quantidade_reviews = ?, latitude = ?, longitude = ?,
          horario = ?, data_coleta = ?
      WHERE place_id = ?
    `).run(
      empresa.nome,
      empresa.telefone,
      empresa.endereco,
      empresa.cidade,
      empresa.categoria,
      empresa.site,
      empresa.nota,
      empresa.quantidade_reviews,
      empresa.latitude,
      empresa.longitude,
      empresa.horario,
      empresa.data_coleta,
      empresa.place_id,
    );

    return { ...empresa, id: existing.id };
  }

  const result = db.prepare(`
    INSERT INTO empresas (nome, telefone, endereco, cidade, categoria, site,
      nota, quantidade_reviews, latitude, longitude, place_id, horario, data_coleta)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    empresa.nome,
    empresa.telefone,
    empresa.endereco,
    empresa.cidade,
    empresa.categoria,
    empresa.site,
    empresa.nota,
    empresa.quantidade_reviews,
    empresa.latitude,
    empresa.longitude,
    empresa.place_id,
    empresa.horario,
    empresa.data_coleta,
  );

  return { ...empresa, id: result.lastInsertRowid as number };
}

function rowToEmpresa(row: Record<string, unknown>): Empresa {
  return {
    id: row.id as number,
    nome: row.nome as string,
    telefone: (row.telefone as string) ?? null,
    endereco: (row.endereco as string) ?? null,
    cidade: row.cidade as string,
    categoria: (row.categoria as string) ?? null,
    site: (row.site as string) ?? null,
    nota: (row.nota as number) ?? null,
    quantidade_reviews: (row.quantidade_reviews as number) ?? null,
    latitude: (row.latitude as number) ?? null,
    longitude: (row.longitude as number) ?? null,
    place_id: row.place_id as string,
    horario: (row.horario as string) ?? null,
    data_coleta: row.data_coleta as string,
  };
}

export function closeDb() {
  if (_db) {
    _db.close();
    _db = null;
  }
}
