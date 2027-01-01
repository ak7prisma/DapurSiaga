import { createClient } from "@supabase/supabase-js";
import { createInitialSeedData } from "../lib/seed-data";

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !key) {
    console.error(
      "NEXT_PUBLIC_SUPABASE_URL atau SUPABASE_SERVICE_ROLE_KEY belum diisi. DapurSiaga akan otomatis menggunakan mode fallback JSON lokal."
    );
    process.exit(1);
  }

  const supabase = createClient(url, key);
  const seed = createInitialSeedData();

  console.log("Menyemai data DapurSiaga ke Supabase...");

  await supabase.from("agent_log").delete().neq("id", "");
  await supabase.from("approvals").delete().neq("id", "");
  await supabase.from("rencana").delete().neq("id", "");
  await supabase.from("pesanan").delete().neq("id", "");
  await supabase.from("resep").delete().neq("id", "");
  await supabase.from("bahan").delete().neq("id", "");
  await supabase.from("menu").delete().neq("id", "");

  const { error: e1 } = await supabase.from("menu").insert(seed.menu);
  if (e1) throw e1;

  const { error: e2 } = await supabase.from("bahan").insert(seed.bahan);
  if (e2) throw e2;

  const { error: e3 } = await supabase.from("resep").insert(seed.resep);
  if (e3) throw e3;

  const { error: e4 } = await supabase.from("pesanan").insert(seed.pesanan);
  if (e4) throw e4;

  const { error: e5 } = await supabase.from("rencana").insert(seed.rencana);
  if (e5) throw e5;

  const { error: e6 } = await supabase.from("approvals").insert(seed.approvals);
  if (e6) throw e6;

  console.log("Seed Supabase selesai! 5 menu, 8 bahan, 3 pesanan Sabtu aktif.");
}

main().catch((err) => {
  console.error("Gagal seed Supabase:", err);
  process.exit(1);
});
