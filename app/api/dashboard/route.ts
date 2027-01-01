import { NextResponse, connection } from "next/server";
import { getDbState, isSupabaseConfigured } from "@/lib/db";
import { cekKapasitas, cekStok, hitungBiaya } from "@/lib/deterministic";
import { DEMO_TANGGAL_SABTU, TARGET_MARGIN_PERSEN } from "@/lib/seed-data";

export async function GET() {
  await connection();
  try {
    const db = await getDbState();
    const biaya = hitungBiaya(
      db.pesanan,
      db.menu,
      db.resep,
      db.bahan,
      TARGET_MARGIN_PERSEN
    );
    const stok = cekStok(db.pesanan, db.resep, db.bahan);
    const kapasitas = cekKapasitas(db.pesanan, db.menu, DEMO_TANGGAL_SABTU);

    return NextResponse.json({
      ...db,
      ringkasan: {
        biaya,
        stok,
        kapasitas,
      },
      config: {
        gemini_configured: Boolean(process.env.GEMINI_API_KEY),
        supabase_configured: isSupabaseConfigured(),
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal memuat data dasbor" },
      { status: 500 }
    );
  }
}
