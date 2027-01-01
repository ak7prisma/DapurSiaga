import { TARGET_MARGIN_PERSEN } from "./seed-data";
import type {
  Approval,
  Bahan,
  ItemBelanja,
  JadwalBatch,
  Menu,
  Pesanan,
  Rencana,
  Resep,
  RescueOption,
} from "./types";

export interface BiayaPerMenuResult {
  menu_id: string;
  menu_nama: string;
  jumlah_porsi: number;
  hpp_per_porsi: number;
  harga_jual_per_porsi: number;
  total_hpp: number;
  total_pendapatan: number;
  margin_rupiah: number;
  margin_persen: number;
}

export interface HitungBiayaResult {
  total_porsi: number;
  total_pendapatan: number;
  total_hpp: number;
  hpp_per_porsi_rata: number;
  margin_rupiah: number;
  margin_persen: number;
  target_margin_persen: number;
  memenuhi_target: boolean;
  rincian_per_pesanan: Array<BiayaPerMenuResult & { pesanan_id: string; nama_pelanggan: string }>;
  kebutuhan_bahan: Array<{
    bahan_id: string;
    nama_bahan: string;
    satuan: string;
    jumlah_dibutuhkan: number;
    harga_satuan: number;
    total_biaya_bahan: number;
  }>;
}

export function round2(val: number): number {
  return Math.round((val + Number.EPSILON) * 100) / 100;
}

export function hitungHppMenu(
  menuId: string,
  resepList: Resep[],
  bahanList: Bahan[]
): number {
  const bahanMap = new Map(bahanList.map((b) => [b.id, b]));
  const items = resepList.filter((r) => r.menu_id === menuId);
  let hpp = 0;
  for (const item of items) {
    const bahan = bahanMap.get(item.bahan_id);
    if (bahan) {
      hpp += item.jumlah_per_porsi * bahan.harga_satuan;
    }
  }
  return Math.round(hpp);
}

export function hitungBiaya(
  pesananList: Pesanan[],
  menuList: Menu[],
  resepList: Resep[],
  bahanList: Bahan[],
  targetMarginPersen: number = TARGET_MARGIN_PERSEN
): HitungBiayaResult {
  const menuMap = new Map(menuList.map((m) => [m.id, m]));
  const bahanMap = new Map(bahanList.map((b) => [b.id, b]));
  const kebutuhanMap = new Map<string, number>();

  let totalPorsi = 0;
  let totalPendapatan = 0;
  let totalHpp = 0;

  const rincian: HitungBiayaResult["rincian_per_pesanan"] = [];

  for (const p of pesananList) {
    const menu = menuMap.get(p.menu_id);
    const hppPerPorsi = hitungHppMenu(p.menu_id, resepList, bahanList);
    const pTotalHpp = hppPerPorsi * p.jumlah_porsi;
    const pTotalPendapatan = p.harga_jual_per_porsi * p.jumlah_porsi;
    const pMarginRupiah = pTotalPendapatan - pTotalHpp;
    const pMarginPersen =
      pTotalPendapatan > 0 ? round2((pMarginRupiah / pTotalPendapatan) * 100) : 0;

    totalPorsi += p.jumlah_porsi;
    totalPendapatan += pTotalPendapatan;
    totalHpp += pTotalHpp;

    rincian.push({
      pesanan_id: p.id,
      nama_pelanggan: p.nama_pelanggan,
      menu_id: p.menu_id,
      menu_nama: menu?.nama ?? p.menu_id,
      jumlah_porsi: p.jumlah_porsi,
      hpp_per_porsi: hppPerPorsi,
      harga_jual_per_porsi: p.harga_jual_per_porsi,
      total_hpp: pTotalHpp,
      total_pendapatan: pTotalPendapatan,
      margin_rupiah: pMarginRupiah,
      margin_persen: pMarginPersen,
    });

    const menuResep = resepList.filter((r) => r.menu_id === p.menu_id);
    for (const r of menuResep) {
      const prev = kebutuhanMap.get(r.bahan_id) ?? 0;
      kebutuhanMap.set(r.bahan_id, round2(prev + r.jumlah_per_porsi * p.jumlah_porsi));
    }
  }

  const marginRupiah = totalPendapatan - totalHpp;
  const marginPersen =
    totalPendapatan > 0 ? round2((marginRupiah / totalPendapatan) * 100) : 0;
  const hppPerPorsiRata = totalPorsi > 0 ? Math.round(totalHpp / totalPorsi) : 0;

  const kebutuhan_bahan = Array.from(kebutuhanMap.entries()).map(([bahanId, qty]) => {
    const b = bahanMap.get(bahanId);
    const hargaSatuan = b?.harga_satuan ?? 0;
    return {
      bahan_id: bahanId,
      nama_bahan: b?.nama ?? bahanId,
      satuan: b?.satuan ?? "unit",
      jumlah_dibutuhkan: qty,
      harga_satuan: hargaSatuan,
      total_biaya_bahan: Math.round(qty * hargaSatuan),
    };
  });

  return {
    total_porsi: totalPorsi,
    total_pendapatan: totalPendapatan,
    total_hpp: totalHpp,
    hpp_per_porsi_rata: hppPerPorsiRata,
    margin_rupiah: marginRupiah,
    margin_persen: marginPersen,
    target_margin_persen: targetMarginPersen,
    memenuhi_target: marginPersen >= targetMarginPersen,
    rincian_per_pesanan: rincian,
    kebutuhan_bahan,
  };
}

export interface CekStokItem extends ItemBelanja {
  stok_bersih: number;
  status_stok: "aman" | "kritis";
}

export interface CekStokResult {
  items: CekStokItem[];
  bahan_kritis: CekStokItem[];
  total_estimasi_belanja: number;
}

export function cekStok(
  pesananAktif: Pesanan[],
  resepList: Resep[],
  bahanList: Bahan[]
): CekStokResult {
  const kebutuhanMap = new Map<string, number>();

  for (const p of pesananAktif) {
    if (p.status === "selesai") continue;
    const menuResep = resepList.filter((r) => r.menu_id === p.menu_id);
    for (const r of menuResep) {
      const prev = kebutuhanMap.get(r.bahan_id) ?? 0;
      kebutuhanMap.set(r.bahan_id, round2(prev + r.jumlah_per_porsi * p.jumlah_porsi));
    }
  }

  const items: CekStokItem[] = bahanList.map((b) => {
    const kebutuhan = kebutuhanMap.get(b.id) ?? 0;
    const stokBersih = round2(b.stok_tersedia - kebutuhan);
    const jumlahBeli = Math.max(0, round2(kebutuhan - b.stok_tersedia));
    const estimasiBiaya = Math.round(jumlahBeli * b.harga_satuan);

    return {
      bahan_id: b.id,
      nama_bahan: b.nama,
      satuan: b.satuan,
      kebutuhan_total: kebutuhan,
      stok_tersedia: b.stok_tersedia,
      stok_bersih: stokBersih,
      jumlah_beli: jumlahBeli,
      harga_satuan: b.harga_satuan,
      estimasi_biaya: estimasiBiaya,
      status_stok: stokBersih < 0 ? "kritis" : "aman",
    };
  });

  const bahan_kritis = items.filter((i) => i.status_stok === "kritis");
  const total_estimasi_belanja = items.reduce((sum, i) => sum + i.estimasi_biaya, 0);

  return {
    items,
    bahan_kritis,
    total_estimasi_belanja,
  };
}

function formatMenitKeJam(totalMenit: number): string {
  const jam = Math.floor(totalMenit / 60) % 24;
  const menit = totalMenit % 60;
  return `${String(jam).padStart(2, "0")}:${String(menit).padStart(2, "0")}`;
}

export interface CekKapasitasResult {
  tanggal: string;
  total_porsi: number;
  total_batch: number;
  total_menit_masak: number;
  kapasitas_menit_harian: number;
  beban_dapur_persen: number;
  bentrok_jadwal: boolean;
  peringatan: string[];
  jadwal_batch: JadwalBatch[];
}

export function cekKapasitas(
  pesananList: Pesanan[],
  menuList: Menu[],
  tanggal: string,
  kapasitasMenitHarian: number = 300 // 06:00 - 11:00 WIB (5 jam sebelum pengiriman pertama)
): CekKapasitasResult {
  const menuMap = new Map(menuList.map((m) => [m.id, m]));
  const pesananHariIni = pesananList.filter(
    (p) => p.tanggal_kirim === tanggal && p.status !== "selesai"
  );

  // Group portions by menu_id so batching is efficient
  const byMenu = new Map<string, { porsi: number; pesananIds: string[] }>();
  for (const p of pesananHariIni) {
    const entry = byMenu.get(p.menu_id) ?? { porsi: 0, pesananIds: [] };
    entry.porsi += p.jumlah_porsi;
    entry.pesananIds.push(p.id);
    byMenu.set(p.menu_id, entry);
  }

  const jadwal_batch: JadwalBatch[] = [];
  let currentMenit = 6 * 60; // mulai 06:00 WIB
  let batchKe = 1;
  let totalMenitMasak = 0;
  let totalPorsi = 0;

  for (const [menuId, info] of byMenu.entries()) {
    const menu = menuMap.get(menuId);
    const porsiPerBatch = menu?.porsi_per_batch ?? 50;
    const durasiMenit = menu?.waktu_masak_menit ?? 45;
    let sisaPorsi = info.porsi;
    totalPorsi += info.porsi;

    while (sisaPorsi > 0) {
      const porsiBatch = Math.min(sisaPorsi, porsiPerBatch);
      const jamMulai = formatMenitKeJam(currentMenit);
      const jamSelesai = formatMenitKeJam(currentMenit + durasiMenit);

      jadwal_batch.push({
        batch_ke: batchKe++,
        menu_id: menuId,
        menu_nama: menu?.nama ?? menuId,
        jumlah_porsi: porsiBatch,
        jam_mulai: jamMulai,
        jam_selesai: jamSelesai,
        durasi_menit: durasiMenit,
        pesanan_ids: info.pesananIds,
      });

      currentMenit += durasiMenit;
      totalMenitMasak += durasiMenit;
      sisaPorsi -= porsiBatch;
    }
  }

  const bebanDapurPersen =
    kapasitasMenitHarian > 0
      ? round2((totalMenitMasak / kapasitasMenitHarian) * 100)
      : 0;
  const bentrokJadwal = totalMenitMasak > kapasitasMenitHarian;
  const peringatan: string[] = [];

  if (bentrokJadwal) {
    peringatan.push(
      `Beban dapur ${totalMenitMasak} menit (${bebanDapurPersen}%) melebihi jendela pagi ${kapasitasMenitHarian} menit (selesai pukul ${formatMenitKeJam(
        6 * 60 + totalMenitMasak
      )} WIB). Disarankan menambah tungku paralel atau memajukan jam mulai masak.`
    );
  }

  return {
    tanggal,
    total_porsi: totalPorsi,
    total_batch: jadwal_batch.length,
    total_menit_masak: totalMenitMasak,
    kapasitas_menit_harian: kapasitasMenitHarian,
    beban_dapur_persen: bebanDapurPersen,
    bentrok_jadwal: bentrokJadwal,
    peringatan,
    jadwal_batch,
  };
}

export function cariTerdampak(
  pesananList: Pesanan[],
  resepList: Resep[],
  options: { bahanId?: string; tanggal?: string }
): Pesanan[] {
  return pesananList.filter((p) => {
    if (p.status === "selesai") return false;
    if (options.tanggal && p.tanggal_kirim !== options.tanggal) return false;
    if (options.bahanId) {
      const usesBahan = resepList.some(
        (r) => r.menu_id === p.menu_id && r.bahan_id === options.bahanId
      );
      if (!usesBahan) return false;
    }
    return true;
  });
}

export function simulasiOpsi(
  pesananTarget: Pesanan,
  menuList: Menu[],
  resepList: Resep[],
  bahanList: Bahan[],
  targetMarginPersen: number = TARGET_MARGIN_PERSEN
): RescueOption[] {
  const menuAsli = menuList.find((m) => m.id === pesananTarget.menu_id);
  const hppSaatIni = hitungHppMenu(pesananTarget.menu_id, resepList, bahanList);
  const perluPersetujuanPelanggan = pesananTarget.status === "terkunci" || pesananTarget.status === "terdampak";

  // Opsi A: Naikkan harga jual agar margin mencapai targetMarginPersen (misal 20%)
  const targetDivisor = 1 - targetMarginPersen / 100;
  const hargaBaruOpsiA =
    targetDivisor > 0
      ? Math.ceil(hppSaatIni / targetDivisor / 100) * 100
      : hppSaatIni;
  const marginRupiahA = hargaBaruOpsiA - hppSaatIni;
  const marginPersenA =
    hargaBaruOpsiA > 0 ? round2((marginRupiahA / hargaBaruOpsiA) * 100) : 0;

  // Opsi B: Substitusi lauk ke Telur-Tempe (harga jual tetap)
  const menuTelurTempe =
    menuList.find((m) => m.id === "menu-telur-tempe") ?? menuAsli;
  const hppOpsiB = menuTelurTempe
    ? hitungHppMenu(menuTelurTempe.id, resepList, bahanList)
    : hppSaatIni;
  const hargaOpsiB = pesananTarget.harga_jual_per_porsi;
  const marginRupiahB = hargaOpsiB - hppOpsiB;
  const marginPersenB =
    hargaOpsiB > 0 ? round2((marginRupiahB / hargaOpsiB) * 100) : 0;

  // Opsi C: Penyesuaian porsi/gramasi (potongan ayam lebih kecil / menu-ayam-hemat)
  const menuHemat = menuList.find((m) => m.id === "menu-ayam-hemat");
  const hppOpsiC = menuHemat
    ? hitungHppMenu(menuHemat.id, resepList, bahanList)
    : Math.round(hppSaatIni * 0.9);
  const hargaOpsiC = pesananTarget.harga_jual_per_porsi;
  const marginRupiahC = hargaOpsiC - hppOpsiC;
  const marginPersenC =
    hargaOpsiC > 0 ? round2((marginRupiahC / hargaOpsiC) * 100) : 0;

  return [
    {
      id: "opsi_a",
      kode: "A",
      kategori: "naik_harga",
      judul: `Naikkan Harga Jual ke Rp${hargaBaruOpsiA.toLocaleString("id-ID")}`,
      deskripsi: `Menjaga menu ${menuAsli?.nama ?? "asli"} tanpa ubah porsi, dengan penyesuaian harga jual +Rp${(
        hargaBaruOpsiA - pesananTarget.harga_jual_per_porsi
      ).toLocaleString("id-ID")}/porsi agar margin kembali aman.`,
      harga_jual_baru: hargaBaruOpsiA,
      hpp_baru_per_porsi: hppSaatIni,
      margin_baru_persen: marginPersenA,
      margin_rupiah_per_porsi: marginRupiahA,
      menu_id_baru: pesananTarget.menu_id,
      menu_nama_baru: menuAsli?.nama ?? pesananTarget.menu_id,
      dampak_stok: "Kebutuhan ayam tetap; perlu beli kekurangan stok ayam di pasar.",
      dampak_kapasitas: "Waktu masak tetap (45 menit/batch).",
      perlu_persetujuan_pelanggan: perluPersetujuanPelanggan,
      rekomendasi: marginPersenA >= targetMarginPersen,
    },
    {
      id: "opsi_b",
      kode: "B",
      kategori: "substitusi_lauk",
      judul: `Ganti Lauk ke ${menuTelurTempe?.nama ?? "Telur-Tempe"}`,
      deskripsi: `Harga jual tetap Rp${hargaOpsiB.toLocaleString(
        "id-ID"
      )}/porsi, mengganti lauk ayam dengan Telur Balado + Tempe Orek sehingga HPP turun drastis.`,
      harga_jual_baru: hargaOpsiB,
      hpp_baru_per_porsi: hppOpsiB,
      margin_baru_persen: marginPersenB,
      margin_rupiah_per_porsi: marginRupiahB,
      menu_id_baru: menuTelurTempe?.id ?? pesananTarget.menu_id,
      menu_nama_baru: menuTelurTempe?.nama ?? "Nasi Kotak Telur-Tempe",
      dampak_stok: `Menghemat ${pesananTarget.jumlah_porsi} porsi stok ayam secara langsung.`,
      dampak_kapasitas: "Lebih cepat 10 menit/batch & kapasitas 60 porsi/batch.",
      perlu_persetujuan_pelanggan: perluPersetujuanPelanggan,
      rekomendasi: marginPersenB >= targetMarginPersen,
    },
    {
      id: "opsi_c",
      kode: "C",
      kategori: "penyesuaian_porsi",
      judul: "Potongan Ayam Lebih Kecil (Gramasi Hemat)",
      deskripsi: `Harga jual tetap Rp${hargaOpsiC.toLocaleString(
        "id-ID"
      )}/porsi dengan penyesuaian gramasi ayam 80% (potong 10 dari potong 8) sehingga HPP turun ke Rp${hppOpsiC.toLocaleString(
        "id-ID"
      )}.`,
      harga_jual_baru: hargaOpsiC,
      hpp_baru_per_porsi: hppOpsiC,
      margin_baru_persen: marginPersenC,
      margin_rupiah_per_porsi: marginRupiahC,
      menu_id_baru: menuHemat?.id ?? pesananTarget.menu_id,
      menu_nama_baru: menuHemat?.nama ?? "Nasi Kotak Ayam (Potong Hemat)",
      dampak_stok: `Menghemat 20% kebutuhan ayam (${Math.round(
        pesananTarget.jumlah_porsi * 0.2
      )} porsi).`,
      dampak_kapasitas: "Waktu masak sedikit lebih cepat (40 menit/batch).",
      perlu_persetujuan_pelanggan: perluPersetujuanPelanggan,
      rekomendasi: marginPersenC >= targetMarginPersen,
    },
  ];
}

export interface GateValidationResult {
  valid: boolean;
  error?: string;
}

export function validateApprovalGates(
  rencana: Rencana | undefined,
  approvals: Approval[]
): GateValidationResult {
  if (!rencana) {
    return { valid: false, error: "Rencana tidak ditemukan." };
  }

  if (rencana.status === "dibatalkan") {
    return {
      valid: false,
      error: "Rencana ini sudah dibatalkan karena ada perubahan data terbaru.",
    };
  }

  if (rencana.status === "disetujui") {
    return { valid: false, error: "Rencana ini sudah diterapkan sebelumnya." };
  }

  const gate2 = approvals.find(
    (a) =>
      a.rencana_id === rencana.id &&
      a.versi_draf === rencana.versi_draf &&
      a.gerbang === 2 &&
      a.status === "disetujui"
  );

  if (!gate2) {
    return {
      valid: false,
      error: `DITOLAK SERVER (Gerbang 2): Belum ada persetujuan pemilik yang valid untuk rencana ${rencana.id} versi ${rencana.versi_draf}.`,
    };
  }

  if (rencana.ringkasan_biaya_json.butuh_persetujuan_pelanggan) {
    const gate3 = approvals.find(
      (a) =>
        a.rencana_id === rencana.id &&
        a.versi_draf === rencana.versi_draf &&
        a.gerbang === 3 &&
        a.status === "disetujui" &&
        a.disetujui_pelanggan_at !== null
    );

    if (!gate3) {
      return {
        valid: false,
        error: `DITOLAK SERVER (Gerbang 3): Opsi mengubah harga/menu pada pesanan terkunci. Konfirmasi persetujuan pelanggan wajib dicatat sebelum finalisasi.`,
      };
    }
  }

  return { valid: true };
}
