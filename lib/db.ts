import fs from "node:fs";
import path from "node:path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { DatabaseState } from "./types";
import { createInitialSeedData } from "./seed-data";

const DATA_DIR = path.join(process.cwd(), ".data");
const DB_FILE = path.join(DATA_DIR, "dapursiaga-db.json");

let memoryStore: DatabaseState | null = null;

function getSupabaseKey(): string | undefined {
  return (
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY
  );
}

function getSupabaseClient(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = getSupabaseKey();
  if (!url || !key) return null;
  return createClient(url, key, {
    auth: { persistSession: false },
  });
}

export function isSupabaseConfigured(): boolean {
  return Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && getSupabaseKey());
}

function readLocalDb(): DatabaseState {
  if (memoryStore) return structuredClone(memoryStore);

  try {
    if (fs.existsSync(DB_FILE)) {
      const raw = fs.readFileSync(DB_FILE, "utf-8");
      const parsed = JSON.parse(raw) as DatabaseState;
      memoryStore = parsed;
      return structuredClone(parsed);
    }
  } catch {
    // Fallback to fresh seed if file corrupted
  }

  const seeded = createInitialSeedData();
  writeLocalDb(seeded);
  return structuredClone(seeded);
}

function writeLocalDb(state: DatabaseState): void {
  memoryStore = structuredClone(state);
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(DB_FILE, JSON.stringify(state, null, 2), "utf-8");
  } catch {
    // Ignore FS write error in read-only serverless environments; memoryStore still persists
  }
}

export async function getDbState(): Promise<DatabaseState> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    return readLocalDb();
  }

  const [menuRes, bahanRes, resepRes, pesananRes, rencanaRes, approvalsRes, logRes] =
    await Promise.all([
      supabase.from("menu").select("*").order("id", { ascending: true }),
      supabase.from("bahan").select("*").order("id", { ascending: true }),
      supabase.from("resep").select("*").order("id", { ascending: true }),
      supabase.from("pesanan").select("*").order("id", { ascending: true }),
      supabase.from("rencana").select("*").order("versi_draf", { ascending: true }),
      supabase.from("approvals").select("*").order("created_at", { ascending: true }),
      supabase.from("agent_log").select("*").order("step_order", { ascending: true }),
    ]);

  const firstError =
    menuRes.error ||
    bahanRes.error ||
    resepRes.error ||
    pesananRes.error ||
    rencanaRes.error ||
    approvalsRes.error ||
    logRes.error;

  if (firstError) {
    throw new Error(`Supabase query error: ${firstError.message}`);
  }

  if ((menuRes.data?.length ?? 0) === 0) {
    const seed = createInitialSeedData();
    await saveDbState(seed);
    return seed;
  }

  return {
    menu: (menuRes.data ?? []).map((m) => ({
      ...m,
      harga_default: Number(m.harga_default),
      waktu_masak_menit: Number(m.waktu_masak_menit),
      porsi_per_batch: Number(m.porsi_per_batch),
    })),
    bahan: (bahanRes.data ?? []).map((b) => ({
      ...b,
      harga_satuan: Number(b.harga_satuan),
      stok_tersedia: Number(b.stok_tersedia),
    })),
    resep: (resepRes.data ?? []).map((r) => ({
      ...r,
      jumlah_per_porsi: Number(r.jumlah_per_porsi),
    })),
    pesanan: (pesananRes.data ?? []).map((p) => ({
      ...p,
      jumlah_porsi: Number(p.jumlah_porsi),
      harga_jual_per_porsi: Number(p.harga_jual_per_porsi),
    })),
    rencana: (rencanaRes.data ?? []).map((r) => ({
      ...r,
      versi_draf: Number(r.versi_draf),
    })),
    approvals: (approvalsRes.data ?? []).map((a) => ({
      ...a,
      versi_draf: Number(a.versi_draf),
      gerbang: Number(a.gerbang) as 1 | 2 | 3,
    })),
    agent_log: (logRes.data ?? []).map((l) => ({
      ...l,
      step_order: Number(l.step_order),
      duration_ms: Number(l.duration_ms),
    })),
  };
}

export async function saveDbState(state: DatabaseState): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    writeLocalDb(state);
    return;
  }

  const delOrder = [
    "agent_log",
    "approvals",
    "rencana",
    "pesanan",
    "resep",
    "bahan",
    "menu",
  ] as const;

  for (const table of delOrder) {
    const { error } = await supabase.from(table).delete().neq("id", "");
    if (error) {
      throw new Error(`Supabase delete error (${table}): ${error.message}`);
    }
  }

  const insertPairs: Array<[string, unknown[]]> = [
    ["menu", state.menu],
    ["bahan", state.bahan],
    ["resep", state.resep],
    ["pesanan", state.pesanan],
    ["rencana", state.rencana],
    ["approvals", state.approvals],
    ["agent_log", state.agent_log],
  ];

  for (const [table, rows] of insertPairs) {
    if (rows.length === 0) continue;
    const { error } = await supabase.from(table).insert(rows);
    if (error) {
      throw new Error(`Supabase insert error (${table}): ${error.message}`);
    }
  }
}

export async function resetDemoDb(): Promise<DatabaseState> {
  const fresh = createInitialSeedData();
  await saveDbState(fresh);
  return fresh;
}
