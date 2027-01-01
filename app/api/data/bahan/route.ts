import { NextResponse } from "next/server";
import { z } from "zod";
import { getDbState, saveDbState } from "@/lib/db";

const UpdateBahanSchema = z.object({
  id: z.string().min(1),
  harga_satuan: z.number().nonnegative().optional(),
  stok_tersedia: z.number().nonnegative().optional(),
});

export async function PATCH(req: Request) {
  try {
    const body = await req.json();
    const parsed = UpdateBahanSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Data bahan tidak valid" },
        { status: 400 }
      );
    }

    const db = await getDbState();
    const bahan = db.bahan.find((b) => b.id === parsed.data.id);
    if (!bahan) {
      return NextResponse.json({ error: "Bahan tidak ditemukan" }, { status: 404 });
    }

    if (parsed.data.harga_satuan !== undefined) {
      bahan.harga_satuan = parsed.data.harga_satuan;
    }
    if (parsed.data.stok_tersedia !== undefined) {
      bahan.stok_tersedia = parsed.data.stok_tersedia;
    }
    bahan.updated_at = new Date().toISOString();

    // Aturan Gerbang 2: jika data bahan berubah, batalkan draf rencana yang belum diterapkan
    for (const r of db.rencana) {
      if (r.status === "draf") {
        r.status = "dibatalkan";
      }
    }

    await saveDbState(db);
    return NextResponse.json({ ok: true, bahan });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal memperbarui bahan" },
      { status: 500 }
    );
  }
}
