import { z } from "zod";

export const PesananStatusEnum = z.enum([
  "draft",
  "menunggu_konfirmasi",
  "terkunci",
  "terdampak",
  "selesai",
]);
export type PesananStatus = z.infer<typeof PesananStatusEnum>;

export const RencanaStatusEnum = z.enum(["draf", "disetujui", "dibatalkan"]);
export type RencanaStatus = z.infer<typeof RencanaStatusEnum>;

export const ApprovalStatusEnum = z.enum(["disetujui", "ditolak"]);
export type ApprovalStatus = z.infer<typeof ApprovalStatusEnum>;

export const MenuSchema = z.object({
  id: z.string().min(1),
  nama: z.string().min(1),
  harga_default: z.number().nonnegative(),
  waktu_masak_menit: z.number().positive(),
  porsi_per_batch: z.number().int().positive(),
});
export type Menu = z.infer<typeof MenuSchema>;

export const BahanSchema = z.object({
  id: z.string().min(1),
  nama: z.string().min(1),
  satuan: z.string().min(1),
  harga_satuan: z.number().nonnegative(),
  stok_tersedia: z.number().nonnegative(),
  updated_at: z.string(),
});
export type Bahan = z.infer<typeof BahanSchema>;

export const ResepSchema = z.object({
  id: z.string().min(1),
  menu_id: z.string().min(1),
  bahan_id: z.string().min(1),
  jumlah_per_porsi: z.number().positive(),
});
export type Resep = z.infer<typeof ResepSchema>;

export const PesananSchema = z.object({
  id: z.string().min(1),
  nama_pelanggan: z.string().min(1),
  menu_id: z.string().min(1),
  jumlah_porsi: z.number().int().positive(),
  tanggal_kirim: z.string().min(1),
  harga_jual_per_porsi: z.number().nonnegative(),
  status: PesananStatusEnum,
  catatan: z.string().default(""),
});
export type Pesanan = z.infer<typeof PesananSchema>;

export const JadwalBatchSchema = z.object({
  batch_ke: z.number().int().positive(),
  menu_id: z.string(),
  menu_nama: z.string(),
  jumlah_porsi: z.number().int().positive(),
  jam_mulai: z.string(),
  jam_selesai: z.string(),
  durasi_menit: z.number().int().positive(),
  pesanan_ids: z.array(z.string()),
});
export type JadwalBatch = z.infer<typeof JadwalBatchSchema>;

export const ItemBelanjaSchema = z.object({
  bahan_id: z.string(),
  nama_bahan: z.string(),
  satuan: z.string(),
  kebutuhan_total: z.number().nonnegative(),
  stok_tersedia: z.number().nonnegative(),
  jumlah_beli: z.number().nonnegative(),
  harga_satuan: z.number().nonnegative(),
  estimasi_biaya: z.number().nonnegative(),
});
export type ItemBelanja = z.infer<typeof ItemBelanjaSchema>;

export const RingkasanBiayaSchema = z.object({
  total_porsi: z.number().int().nonnegative(),
  total_pendapatan: z.number().nonnegative(),
  total_hpp: z.number().nonnegative(),
  hpp_per_porsi_rata: z.number().nonnegative(),
  margin_rupiah: z.number(),
  margin_persen: z.number(),
  target_margin_persen: z.number(),
  memenuhi_target: z.boolean(),
  opsi_terpilih_id: z.string().optional(),
  opsi_terpilih_judul: z.string().optional(),
  butuh_persetujuan_pelanggan: z.boolean().optional(),
  perubahan_pesanan: z
    .array(
      z.object({
        pesanan_id: z.string(),
        nama_pelanggan: z.string(),
        menu_id_baru: z.string().optional(),
        harga_jual_baru: z.number().optional(),
        jumlah_porsi_baru: z.number().int().positive().optional(),
        catatan_tambahan: z.string().optional(),
      })
    )
    .optional(),
});
export type RingkasanBiaya = z.infer<typeof RingkasanBiayaSchema>;

export const RencanaSchema = z.object({
  id: z.string().min(1),
  versi_draf: z.number().int().positive(),
  tanggal: z.string().min(1),
  jadwal_masak_json: z.array(JadwalBatchSchema),
  daftar_belanja_json: z.array(ItemBelanjaSchema),
  ringkasan_biaya_json: RingkasanBiayaSchema,
  status: RencanaStatusEnum,
});
export type Rencana = z.infer<typeof RencanaSchema>;

export const ApprovalSchema = z.object({
  id: z.string().min(1),
  rencana_id: z.string().min(1),
  versi_draf: z.number().int().positive(),
  gerbang: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  status: ApprovalStatusEnum,
  catatan_pemilik: z.string().default(""),
  disetujui_pelanggan_at: z.string().nullable(),
  created_at: z.string(),
});
export type Approval = z.infer<typeof ApprovalSchema>;

export const AgentLogSchema = z.object({
  id: z.string().min(1),
  session_id: z.string().min(1),
  step_order: z.number().int().positive(),
  tool_name: z.string().min(1),
  input_json: z.record(z.string(), z.unknown()),
  output_json: z.record(z.string(), z.unknown()),
  status: z.enum(["success", "error", "blocked", "pending"]),
  duration_ms: z.number().int().nonnegative(),
  created_at: z.string(),
});
export type AgentLog = z.infer<typeof AgentLogSchema>;

export interface DatabaseState {
  menu: Menu[];
  bahan: Bahan[];
  resep: Resep[];
  pesanan: Pesanan[];
  rencana: Rencana[];
  approvals: Approval[];
  agent_log: AgentLog[];
}

export interface RescueOption {
  id: "opsi_a" | "opsi_b" | "opsi_c";
  kode: "A" | "B" | "C";
  kategori: "naik_harga" | "substitusi_lauk" | "penyesuaian_porsi";
  judul: string;
  deskripsi: string;
  harga_jual_baru: number;
  hpp_baru_per_porsi: number;
  margin_baru_persen: number;
  margin_rupiah_per_porsi: number;
  menu_id_baru: string;
  menu_nama_baru: string;
  dampak_stok: string;
  dampak_kapasitas: string;
  perlu_persetujuan_pelanggan: boolean;
  rekomendasi: boolean;
}
