import { NextResponse } from "next/server";
import { z } from "zod";
import { processGate2And3Approval } from "@/lib/agent-orchestrator";

const ApproveSchema = z.object({
  rencana_id: z.string().min(1),
  opsi_terpilih: z
    .object({
      id: z.enum(["opsi_a", "opsi_b", "opsi_c"]),
      kode: z.enum(["A", "B", "C"]),
      kategori: z.enum(["naik_harga", "substitusi_lauk", "penyesuaian_porsi"]),
      judul: z.string(),
      deskripsi: z.string(),
      harga_jual_baru: z.number(),
      hpp_baru_per_porsi: z.number(),
      margin_baru_persen: z.number(),
      margin_rupiah_per_porsi: z.number(),
      menu_id_baru: z.string(),
      menu_nama_baru: z.string(),
      dampak_stok: z.string(),
      dampak_kapasitas: z.string(),
      perlu_persetujuan_pelanggan: z.boolean(),
      rekomendasi: z.boolean(),
    })
    .optional(),
  pesanan_target_id: z.string().optional(),
  keputusan: z.enum(["disetujui", "ditolak"]),
  catatan_pemilik: z.string().optional(),
  pelanggan_sudah_setuju: z.boolean().optional(),
});

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = ApproveSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Payload persetujuan tidak valid" },
        { status: 400 }
      );
    }

    const result = await processGate2And3Approval({
      rencanaId: parsed.data.rencana_id,
      opsiTerpilih: parsed.data.opsi_terpilih,
      pesananTargetId: parsed.data.pesanan_target_id,
      keputusan: parsed.data.keputusan,
      catatanPemilik: parsed.data.catatan_pemilik,
      pelangganSudahSetuju: parsed.data.pelanggan_sudah_setuju,
    });

    if (result.status === "menunggu_gerbang_3") {
      return NextResponse.json(result, { status: 409 });
    }

    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal memproses persetujuan" },
      { status: 500 }
    );
  }
}
