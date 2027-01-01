-- DapurSiaga PostgreSQL Schema (Supabase)
-- Jalankan di Supabase SQL Editor

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE IF NOT EXISTS menu (
  id TEXT PRIMARY KEY,
  nama TEXT NOT NULL,
  harga_default INTEGER NOT NULL CHECK (harga_default >= 0),
  waktu_masak_menit INTEGER NOT NULL CHECK (waktu_masak_menit > 0),
  porsi_per_batch INTEGER NOT NULL CHECK (porsi_per_batch > 0)
);

CREATE TABLE IF NOT EXISTS bahan (
  id TEXT PRIMARY KEY,
  nama TEXT NOT NULL,
  satuan TEXT NOT NULL,
  harga_satuan INTEGER NOT NULL CHECK (harga_satuan >= 0),
  stok_tersedia NUMERIC(12, 3) NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS resep (
  id TEXT PRIMARY KEY,
  menu_id TEXT NOT NULL REFERENCES menu(id) ON DELETE CASCADE,
  bahan_id TEXT NOT NULL REFERENCES bahan(id) ON DELETE CASCADE,
  jumlah_per_porsi NUMERIC(12, 4) NOT NULL CHECK (jumlah_per_porsi > 0),
  UNIQUE (menu_id, bahan_id)
);

CREATE TABLE IF NOT EXISTS pesanan (
  id TEXT PRIMARY KEY,
  nama_pelanggan TEXT NOT NULL,
  menu_id TEXT NOT NULL REFERENCES menu(id),
  jumlah_porsi INTEGER NOT NULL CHECK (jumlah_porsi > 0),
  tanggal_kirim TEXT NOT NULL,
  harga_jual_per_porsi INTEGER NOT NULL CHECK (harga_jual_per_porsi >= 0),
  status TEXT NOT NULL CHECK (status IN ('draft', 'menunggu_konfirmasi', 'terkunci', 'terdampak', 'selesai')),
  catatan TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS rencana (
  id TEXT PRIMARY KEY,
  versi_draf INTEGER NOT NULL DEFAULT 1,
  tanggal TEXT NOT NULL,
  jadwal_masak_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  daftar_belanja_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  ringkasan_biaya_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  status TEXT NOT NULL CHECK (status IN ('draf', 'disetujui', 'dibatalkan'))
);

CREATE TABLE IF NOT EXISTS approvals (
  id TEXT PRIMARY KEY,
  rencana_id TEXT NOT NULL REFERENCES rencana(id) ON DELETE CASCADE,
  versi_draf INTEGER NOT NULL,
  gerbang INTEGER NOT NULL CHECK (gerbang IN (1, 2, 3)),
  status TEXT NOT NULL CHECK (status IN ('disetujui', 'ditolak')),
  catatan_pemilik TEXT NOT NULL DEFAULT '',
  disetujui_pelanggan_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS agent_log (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL,
  step_order INTEGER NOT NULL,
  tool_name TEXT NOT NULL,
  input_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  output_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  status TEXT NOT NULL CHECK (status IN ('success', 'error', 'blocked', 'pending')),
  duration_ms INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_pesanan_tanggal ON pesanan(tanggal_kirim);
CREATE INDEX IF NOT EXISTS idx_pesanan_status ON pesanan(status);
CREATE INDEX IF NOT EXISTS idx_approvals_rencana ON approvals(rencana_id, versi_draf, gerbang);
CREATE INDEX IF NOT EXISTS idx_agent_log_session ON agent_log(session_id, step_order);
