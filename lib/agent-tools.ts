import { GoogleGenAI, Type } from "@google/genai";
import { z } from "zod";
import {
  cariTerdampak,
  cekKapasitas,
  cekStok,
  hitungBiaya,
  simulasiOpsi,
  validateApprovalGates,
} from "./deterministic";
import { generateInvoiceDpPdf, generateWhatsAppDraft } from "./documents";
import { DEMO_TANGGAL_SABTU, TARGET_MARGIN_PERSEN } from "./seed-data";
import type {
  AgentLog,
  DatabaseState,
  Menu,
  Pesanan,
  Rencana,
  RescueOption,
} from "./types";

export const ParsedOrderSchema = z.object({
  nama_pelanggan: z.string(),
  menu_id: z.string(),
  menu_nama: z.string(),
  jumlah_porsi: z.number().int().positive().nullable(),
  tanggal_kirim: z.string().nullable(),
  harga_jual_per_porsi: z.number().nonnegative().nullable(),
  catatan: z.string(),
  data_kurang: z.array(z.string()),
  sumber_parser: z.enum(["gemini", "fallback_deterministik"]),
});
export type ParsedOrder = z.infer<typeof ParsedOrderSchema>;

export interface ToolExecutionContext {
  db: DatabaseState;
  sessionId: string;
  stepOrder: number;
}

export function createAgentLog(params: {
  sessionId: string;
  stepOrder: number;
  toolName: string;
  input: Record<string, unknown>;
  output: Record<string, unknown>;
  status: "success" | "error" | "blocked" | "pending";
  durationMs: number;
}): AgentLog {
  return {
    id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    session_id: params.sessionId,
    step_order: params.stepOrder,
    tool_name: params.toolName,
    input_json: params.input,
    output_json: params.output,
    status: params.status,
    duration_ms: params.durationMs,
    created_at: new Date().toISOString(),
  };
}

function fallbackParseChatOrder(chatText: string, menuList: Menu[]): ParsedOrder {
  const lower = chatText.toLowerCase();

  // Detect menu
  let matchedMenu = menuList.find((m) => m.id === "menu-ayam") ?? menuList[0];
  if (lower.includes("telur") || lower.includes("tempe")) {
    matchedMenu = menuList.find((m) => m.id === "menu-telur-tempe") ?? matchedMenu;
  } else if (lower.includes("rendang") || lower.includes("sapi")) {
    matchedMenu = menuList.find((m) => m.id === "menu-rendang") ?? matchedMenu;
  } else if (lower.includes("tumpeng")) {
    matchedMenu = menuList.find((m) => m.id === "menu-tumpeng") ?? matchedMenu;
  } else if (lower.includes("hemat")) {
    matchedMenu = menuList.find((m) => m.id === "menu-ayam-hemat") ?? matchedMenu;
  }

  // Detect portions (e.g., "100 porsi", "50 kotak", "75 box")
  const porsiMatch = chatText.match(/(\d+)\s*(?:porsi|kotak|box|pax)/i);
  const jumlahPorsi = porsiMatch ? parseInt(porsiMatch[1], 10) : null;

  // Detect price (e.g., "@25000", "25.000", "25rb", "Rp25.000")
  let harga: number | null = null;
  const rbMatch = chatText.match(/(?:rp\.?\s*|@\s*)?(\d+(?:[.,]\d+)?)\s*(?:rb|ribu)/i);
  if (rbMatch) {
    harga = Math.round(parseFloat(rbMatch[1].replace(",", ".")) * 1000);
  } else {
    const numPriceMatch = chatText.match(/(?:rp\.?\s*|@\s*)(\d{2,3}[.,]\d{3}|\d{4,6})/i);
    if (numPriceMatch) {
      harga = parseInt(numPriceMatch[1].replace(/[.,]/g, ""), 10);
    }
  }
  if (harga === null) {
    harga = matchedMenu.harga_default;
  }

  // Detect date
  const isoDateMatch = chatText.match(/\b(\d{4}-\d{2}-\d{2})\b/);
  let tanggalKirim: string | null = isoDateMatch ? isoDateMatch[1] : null;
  if (!tanggalKirim && lower.includes("sabtu")) {
    tanggalKirim = DEMO_TANGGAL_SABTU;
  }

  // Detect customer name
  const nameMatch = chatText.match(
    /(?:dari|atas nama|nama|pelanggan|bu|pak|pt|cv)\s+([A-Za-z0-9\s.&]{2,30}?)(?:,|\.|untuk|pesan|order|\d|$)/i
  );
  const namaPelanggan = nameMatch ? nameMatch[1].trim() : "Pelanggan Baru (Chat)";

  const dataKurang: string[] = [];
  if (!jumlahPorsi) dataKurang.push("jumlah_porsi");
  if (!tanggalKirim) dataKurang.push("tanggal_kirim");

  return {
    nama_pelanggan: namaPelanggan,
    menu_id: matchedMenu.id,
    menu_nama: matchedMenu.nama,
    jumlah_porsi: jumlahPorsi,
    tanggal_kirim: tanggalKirim,
    harga_jual_per_porsi: harga,
    catatan: chatText.trim(),
    data_kurang: dataKurang,
    sumber_parser: "fallback_deterministik",
  };
}

/** Tool 1: baca_pesanan (LLM Structured Output + Fallback) */
export async function toolBacaPesanan(
  ctx: ToolExecutionContext,
  chatText: string
): Promise<{ result: ParsedOrder; log: AgentLog }> {
  const start = Date.now();
  const apiKey = process.env.GEMINI_API_KEY;
  let parsed: ParsedOrder;

  if (apiKey) {
    try {
      const ai = new GoogleGenAI({ apiKey });
      const menuContext = ctx.db.menu
        .map((m) => `${m.id}: ${m.nama} (default Rp${m.harga_default})`)
        .join("; ");

      const response = await ai.models.generateContent({
        model: "gemini-2.5-flash",
        contents: `Ekstrak data pesanan katering dari pesan WhatsApp berikut menjadi JSON terstruktur.
Daftar menu yang tersedia: ${menuContext}.
Tanggal referensi Sabtu terdekat: ${DEMO_TANGGAL_SABTU}.
Jika ada field yang tidak disebutkan di pesan, isi null dan sebutkan di data_kurang.

Pesan pelanggan: "${chatText}"`,
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              nama_pelanggan: { type: Type.STRING },
              menu_id: { type: Type.STRING },
              menu_nama: { type: Type.STRING },
              jumlah_porsi: { type: Type.INTEGER, nullable: true },
              tanggal_kirim: { type: Type.STRING, nullable: true },
              harga_jual_per_porsi: { type: Type.INTEGER, nullable: true },
              catatan: { type: Type.STRING },
              data_kurang: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
            required: [
              "nama_pelanggan",
              "menu_id",
              "menu_nama",
              "catatan",
              "data_kurang",
            ],
          },
        },
      });

      const rawJson = JSON.parse(response.text ?? "{}");
      const matchedMenu =
        ctx.db.menu.find((m) => m.id === rawJson.menu_id) ?? ctx.db.menu[0];

      parsed = ParsedOrderSchema.parse({
        nama_pelanggan: rawJson.nama_pelanggan || "Pelanggan Baru",
        menu_id: matchedMenu.id,
        menu_nama: matchedMenu.nama,
        jumlah_porsi: rawJson.jumlah_porsi ?? null,
        tanggal_kirim: rawJson.tanggal_kirim ?? null,
        harga_jual_per_porsi:
          rawJson.harga_jual_per_porsi ?? matchedMenu.harga_default,
        catatan: rawJson.catatan || chatText,
        data_kurang: Array.isArray(rawJson.data_kurang)
          ? rawJson.data_kurang
          : [],
        sumber_parser: "gemini",
      });
    } catch {
      parsed = fallbackParseChatOrder(chatText, ctx.db.menu);
    }
  } else {
    parsed = fallbackParseChatOrder(chatText, ctx.db.menu);
  }

  const log = createAgentLog({
    sessionId: ctx.sessionId,
    stepOrder: ctx.stepOrder,
    toolName: "baca_pesanan",
    input: { chat_text: chatText },
    output: parsed as unknown as Record<string, unknown>,
    status: "success",
    durationMs: Date.now() - start,
  });

  return { result: parsed, log };
}

/** Tool 2: cek_stok (DB Query + Deterministik) */
export function toolCekStok(
  ctx: ToolExecutionContext,
  pesananOverride?: Pesanan[]
) {
  const start = Date.now();
  const targetPesanan = pesananOverride ?? ctx.db.pesanan;
  const result = cekStok(targetPesanan, ctx.db.resep, ctx.db.bahan);

  const log = createAgentLog({
    sessionId: ctx.sessionId,
    stepOrder: ctx.stepOrder,
    toolName: "cek_stok",
    input: { jumlah_pesanan_aktif: targetPesanan.length },
    output: {
      bahan_kritis_count: result.bahan_kritis.length,
      bahan_kritis: result.bahan_kritis.map((b) => ({
        nama: b.nama_bahan,
        stok_bersih: b.stok_bersih,
        jumlah_beli: b.jumlah_beli,
      })),
      total_estimasi_belanja: result.total_estimasi_belanja,
    },
    status: "success",
    durationMs: Date.now() - start,
  });

  return { result, log };
}

/** Tool 3: hitung_biaya (Kode Deterministik) */
export function toolHitungBiaya(
  ctx: ToolExecutionContext,
  pesananOverride?: Pesanan[]
) {
  const start = Date.now();
  const targetPesanan = pesananOverride ?? ctx.db.pesanan;
  const result = hitungBiaya(
    targetPesanan,
    ctx.db.menu,
    ctx.db.resep,
    ctx.db.bahan,
    TARGET_MARGIN_PERSEN
  );

  const log = createAgentLog({
    sessionId: ctx.sessionId,
    stepOrder: ctx.stepOrder,
    toolName: "hitung_biaya",
    input: { jumlah_pesanan: targetPesanan.length, target_margin: TARGET_MARGIN_PERSEN },
    output: {
      total_porsi: result.total_porsi,
      total_pendapatan: result.total_pendapatan,
      total_hpp: result.total_hpp,
      hpp_per_porsi_rata: result.hpp_per_porsi_rata,
      margin_persen: result.margin_persen,
      memenuhi_target: result.memenuhi_target,
    },
    status: "success",
    durationMs: Date.now() - start,
  });

  return { result, log };
}

/** Tool 4: cek_kapasitas (Kode Deterministik) */
export function toolCekKapasitas(
  ctx: ToolExecutionContext,
  tanggal: string = DEMO_TANGGAL_SABTU,
  pesananOverride?: Pesanan[]
) {
  const start = Date.now();
  const targetPesanan = pesananOverride ?? ctx.db.pesanan;
  const result = cekKapasitas(targetPesanan, ctx.db.menu, tanggal);

  const log = createAgentLog({
    sessionId: ctx.sessionId,
    stepOrder: ctx.stepOrder,
    toolName: "cek_kapasitas",
    input: { tanggal },
    output: {
      total_porsi: result.total_porsi,
      total_batch: result.total_batch,
      total_menit_masak: result.total_menit_masak,
      beban_dapur_persen: result.beban_dapur_persen,
      bentrok_jadwal: result.bentrok_jadwal,
    },
    status: "success",
    durationMs: Date.now() - start,
  });

  return { result, log };
}

/** Tool 5: cari_terdampak (DB Query) */
export function toolCariTerdampak(
  ctx: ToolExecutionContext,
  options: { bahanId?: string; tanggal?: string }
) {
  const start = Date.now();
  const terdampak = cariTerdampak(ctx.db.pesanan, ctx.db.resep, options);

  const log = createAgentLog({
    sessionId: ctx.sessionId,
    stepOrder: ctx.stepOrder,
    toolName: "cari_terdampak",
    input: options,
    output: {
      jumlah_terdampak: terdampak.length,
      pesanan_ids: terdampak.map((p) => p.id),
    },
    status: "success",
    durationMs: Date.now() - start,
  });

  return { result: terdampak, log };
}

/** Tool 6: simulasi_opsi (Kode Deterministik) */
export function toolSimulasiOpsi(
  ctx: ToolExecutionContext,
  pesananTarget: Pesanan
) {
  const start = Date.now();
  const opsi = simulasiOpsi(
    pesananTarget,
    ctx.db.menu,
    ctx.db.resep,
    ctx.db.bahan,
    TARGET_MARGIN_PERSEN
  );

  const log = createAgentLog({
    sessionId: ctx.sessionId,
    stepOrder: ctx.stepOrder,
    toolName: "simulasi_opsi",
    input: {
      pesanan_id: pesananTarget.id,
      nama_pelanggan: pesananTarget.nama_pelanggan,
      jumlah_porsi: pesananTarget.jumlah_porsi,
    },
    output: {
      opsi: opsi.map((o) => ({
        kode: o.kode,
        judul: o.judul,
        harga_jual_baru: o.harga_jual_baru,
        hpp_baru: o.hpp_baru_per_porsi,
        margin_persen: o.margin_baru_persen,
      })),
    },
    status: "success",
    durationMs: Date.now() - start,
  });

  return { result: opsi, log };
}

/** Tool 7: susun_rencana (Write Draft - tidak mengunci DB utama) */
export function toolSusunRencana(
  ctx: ToolExecutionContext,
  params: {
    tanggal: string;
    opsiTerpilih?: RescueOption;
    pesananTargetId?: string;
  }
) {
  const start = Date.now();
  const { tanggal, opsiTerpilih, pesananTargetId } = params;

  // Simulasikan state pesanan dengan opsi terpilih (tanpa mengubah ctx.db.pesanan)
  const simulatedPesanan = ctx.db.pesanan.map((p) => {
    if (opsiTerpilih && pesananTargetId && p.id === pesananTargetId) {
      return {
        ...p,
        menu_id: opsiTerpilih.menu_id_baru,
        harga_jual_per_porsi: opsiTerpilih.harga_jual_baru,
      };
    }
    return p;
  });

  const biaya = hitungBiaya(
    simulatedPesanan,
    ctx.db.menu,
    ctx.db.resep,
    ctx.db.bahan,
    TARGET_MARGIN_PERSEN
  );
  const stok = cekStok(simulatedPesanan, ctx.db.resep, ctx.db.bahan);
  const kapasitas = cekKapasitas(simulatedPesanan, ctx.db.menu, tanggal);

  // Batalkan draf lama
  for (const r of ctx.db.rencana) {
    if (r.status === "draf") {
      r.status = "dibatalkan";
    }
  }

  const maxVersi = ctx.db.rencana.reduce(
    (max, r) => Math.max(max, r.versi_draf),
    0
  );
  const versiBaru = maxVersi + 1;

  const targetOrder = pesananTargetId
    ? ctx.db.pesanan.find((p) => p.id === pesananTargetId)
    : undefined;

  const butuhPersetujuanPelanggan = Boolean(
    opsiTerpilih &&
      targetOrder &&
      (targetOrder.status === "terkunci" || targetOrder.status === "terdampak")
  );

  const rencanaBaru: Rencana = {
    id: `rencana-v${versiBaru}-${Date.now().toString().slice(-4)}`,
    versi_draf: versiBaru,
    tanggal,
    jadwal_masak_json: kapasitas.jadwal_batch,
    daftar_belanja_json: stok.items.filter((i) => i.jumlah_beli > 0),
    ringkasan_biaya_json: {
      total_porsi: biaya.total_porsi,
      total_pendapatan: biaya.total_pendapatan,
      total_hpp: biaya.total_hpp,
      hpp_per_porsi_rata: biaya.hpp_per_porsi_rata,
      margin_rupiah: biaya.margin_rupiah,
      margin_persen: biaya.margin_persen,
      target_margin_persen: TARGET_MARGIN_PERSEN,
      memenuhi_target: biaya.memenuhi_target,
      opsi_terpilih_id: opsiTerpilih?.id,
      opsi_terpilih_judul: opsiTerpilih?.judul,
      butuh_persetujuan_pelanggan: butuhPersetujuanPelanggan,
      perubahan_pesanan:
        opsiTerpilih && targetOrder
          ? [
              {
                pesanan_id: targetOrder.id,
                nama_pelanggan: targetOrder.nama_pelanggan,
                menu_id_baru: opsiTerpilih.menu_id_baru,
                harga_jual_baru: opsiTerpilih.harga_jual_baru,
                catatan_tambahan: `Penyelamatan: ${opsiTerpilih.judul}`,
              },
            ]
          : undefined,
    },
    status: "draf",
  };

  ctx.db.rencana.push(rencanaBaru);

  const log = createAgentLog({
    sessionId: ctx.sessionId,
    stepOrder: ctx.stepOrder,
    toolName: "susun_rencana",
    input: {
      tanggal,
      versi_draf: versiBaru,
      opsi_terpilih: opsiTerpilih?.judul ?? "Rencana Standar",
    },
    output: {
      rencana_id: rencanaBaru.id,
      versi_draf: rencanaBaru.versi_draf,
      margin_persen: biaya.margin_persen,
      total_batch: kapasitas.total_batch,
      item_belanja: rencanaBaru.daftar_belanja_json.length,
      butuh_persetujuan_pelanggan: butuhPersetujuanPelanggan,
    },
    status: "success",
    durationMs: Date.now() - start,
  });

  return { result: rencanaBaru, log };
}

/** Tool 8: terapkan_rencana (Write DB - Protected oleh Gerbang 2 & 3) */
export function toolTerapkanRencana(
  ctx: ToolExecutionContext,
  rencanaId: string
): { success: boolean; error?: string; rencana?: Rencana; log: AgentLog } {
  const start = Date.now();
  const rencana = ctx.db.rencana.find((r) => r.id === rencanaId);
  const check = validateApprovalGates(rencana, ctx.db.approvals);

  if (!check.valid || !rencana) {
    const log = createAgentLog({
      sessionId: ctx.sessionId,
      stepOrder: ctx.stepOrder,
      toolName: "terapkan_rencana",
      input: { rencana_id: rencanaId },
      output: { error: check.error ?? "Validasi gagal" },
      status: "blocked",
      durationMs: Date.now() - start,
    });
    return { success: false, error: check.error, log };
  }

  // Terapkan perubahan ke pesanan utama
  const perubahanList = rencana.ringkasan_biaya_json.perubahan_pesanan ?? [];
  for (const ch of perubahanList) {
    const p = ctx.db.pesanan.find((o) => o.id === ch.pesanan_id);
    if (p) {
      if (ch.menu_id_baru) p.menu_id = ch.menu_id_baru;
      if (ch.harga_jual_baru !== undefined) p.harga_jual_per_porsi = ch.harga_jual_baru;
      if (ch.jumlah_porsi_baru !== undefined) p.jumlah_porsi = ch.jumlah_porsi_baru;
      if (ch.catatan_tambahan) {
        p.catatan = p.catatan ? `${p.catatan} | ${ch.catatan_tambahan}` : ch.catatan_tambahan;
      }
      p.status = "terkunci";
    }
  }

  // Pastikan semua pesanan terdampak kembali terkunci setelah rencana diterapkan
  for (const p of ctx.db.pesanan) {
    if (p.status === "terdampak") {
      p.status = "terkunci";
    }
  }

  rencana.status = "disetujui";

  const log = createAgentLog({
    sessionId: ctx.sessionId,
    stepOrder: ctx.stepOrder,
    toolName: "terapkan_rencana",
    input: { rencana_id: rencanaId, versi_draf: rencana.versi_draf },
    output: {
      status: "disetujui",
      pesanan_diperbarui: perubahanList.length,
      margin_baru_persen: rencana.ringkasan_biaya_json.margin_persen,
    },
    status: "success",
    durationMs: Date.now() - start,
  });

  return { success: true, rencana, log };
}

/** Tool 9: buat_dokumen (File Generator: PDF Invoice DP + WhatsApp Draft) */
export function toolBuatDokumen(
  ctx: ToolExecutionContext,
  params: { pesananId: string; rencanaId?: string; opsi?: RescueOption }
) {
  const start = Date.now();
  const pesanan = ctx.db.pesanan.find((p) => p.id === params.pesananId);
  if (!pesanan) {
    const log = createAgentLog({
      sessionId: ctx.sessionId,
      stepOrder: ctx.stepOrder,
      toolName: "buat_dokumen",
      input: params,
      output: { error: "Pesanan tidak ditemukan" },
      status: "error",
      durationMs: Date.now() - start,
    });
    return { result: null, log };
  }

  const rencana = params.rencanaId
    ? ctx.db.rencana.find((r) => r.id === params.rencanaId)
    : undefined;

  const docResult = generateInvoiceDpPdf({
    pesanan,
    menuList: ctx.db.menu,
    rencana,
  });

  if (params.opsi) {
    const menu = ctx.db.menu.find((m) => m.id === pesanan.menu_id);
    docResult.whatsapp_draft = generateWhatsAppDraft({
      pesanan,
      menuNama: menu?.nama ?? pesanan.menu_id,
      opsi: params.opsi,
    });
  }

  const log = createAgentLog({
    sessionId: ctx.sessionId,
    stepOrder: ctx.stepOrder,
    toolName: "buat_dokumen",
    input: { pesanan_id: pesanan.id },
    output: {
      invoice_nomor: docResult.invoice_nomor,
      total_tagihan: docResult.total_tagihan,
      dp_minimal: docResult.dp_minimal,
    },
    status: "success",
    durationMs: Date.now() - start,
  });

  return { result: docResult, log };
}
