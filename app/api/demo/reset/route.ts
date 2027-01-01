import { NextResponse } from "next/server";
import { resetDemoDb } from "@/lib/db";

export async function POST() {
  try {
    const fresh = await resetDemoDb();
    return NextResponse.json({
      ok: true,
      message: "Data demo berhasil dikembalikan ke skenario awal Sabtu.",
      pesanan_count: fresh.pesanan.length,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal reset data demo" },
      { status: 500 }
    );
  }
}
