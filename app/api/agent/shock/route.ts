import { NextResponse } from "next/server";
import { z } from "zod";
import { runShockRescueFlow } from "@/lib/agent-orchestrator";

const ShockSchema = z.object({
  bahan_id: z.string().min(1).default("bahan-ayam"),
  harga_baru: z.number().nonnegative(),
  pesanan_id_tambah: z.string().optional(),
  tambahan_porsi: z.number().int().nonnegative().optional(),
  target_pesanan_id: z.string().optional(),
});

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = ShockSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Parameter simulasi tidak valid" },
        { status: 400 }
      );
    }

    const result = await runShockRescueFlow({
      bahanId: parsed.data.bahan_id,
      hargaBaru: parsed.data.harga_baru,
      pesananIdTambah: parsed.data.pesanan_id_tambah,
      tambahanPorsi: parsed.data.tambahan_porsi,
      targetPesananId: parsed.data.target_pesanan_id,
    });
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal menjalankan simulasi agen" },
      { status: 500 }
    );
  }
}
