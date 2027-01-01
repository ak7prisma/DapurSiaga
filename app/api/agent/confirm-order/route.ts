import { NextResponse } from "next/server";
import { z } from "zod";
import { confirmGate1Order } from "@/lib/agent-orchestrator";

const ConfirmOrderSchema = z.object({
  nama_pelanggan: z.string().min(1),
  menu_id: z.string().min(1),
  jumlah_porsi: z.number().int().positive(),
  tanggal_kirim: z.string().min(1),
  harga_jual_per_porsi: z.number().nonnegative(),
  catatan: z.string().default(""),
});

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = ConfirmOrderSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Data pesanan tidak valid" },
        { status: 400 }
      );
    }

    const result = await confirmGate1Order(parsed.data);
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal menyimpan pesanan" },
      { status: 500 }
    );
  }
}
