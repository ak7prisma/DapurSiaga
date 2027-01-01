import { describe, expect, it } from "vitest";
import {
  cariTerdampak,
  cekKapasitas,
  cekStok,
  hitungBiaya,
  simulasiOpsi,
  validateApprovalGates,
} from "../deterministic";
import { createInitialSeedData, DEMO_TANGGAL_SABTU } from "../seed-data";
import type { Approval, Rencana } from "../types";

describe("DapurSiaga Deterministic Engine", () => {
  it("menghitung HPP awal Rp19.000 dan Margin 24% untuk skenario awal Sabtu", () => {
    const db = createInitialSeedData();
    const hasil = hitungBiaya(db.pesanan, db.menu, db.resep, db.bahan, 20);

    expect(hasil.total_porsi).toBe(250);
    expect(hasil.total_pendapatan).toBe(6250000);
    expect(hasil.total_hpp).toBe(4750000);
    expect(hasil.hpp_per_porsi_rata).toBe(19000);
    expect(hasil.margin_persen).toBe(24);
    expect(hasil.memenuhi_target).toBe(true);
  });

  it("mendeteksi margin anjlok ke 12% saat harga ayam naik ke Rp10.000", () => {
    const db = createInitialSeedData();
    const ayam = db.bahan.find((b) => b.id === "bahan-ayam")!;
    ayam.harga_satuan = 10000;

    const hasil = hitungBiaya(db.pesanan, db.menu, db.resep, db.bahan, 20);

    expect(hasil.hpp_per_porsi_rata).toBe(22000);
    expect(hasil.margin_persen).toBe(12);
    expect(hasil.memenuhi_target).toBe(false);
  });

  it("menghitung stok bersih dan kekurangan beli saat pesanan B +50 porsi (total 300)", () => {
    const db = createInitialSeedData();
    const pesananB = db.pesanan.find((p) => p.id === "pesanan-b")!;
    pesananB.jumlah_porsi += 50; // 110 porsi -> total 300 porsi

    const stok = cekStok(db.pesanan, db.resep, db.bahan);
    const ayamStok = stok.items.find((i) => i.bahan_id === "bahan-ayam")!;

    expect(ayamStok.kebutuhan_total).toBe(300);
    expect(ayamStok.stok_tersedia).toBe(180);
    expect(ayamStok.stok_bersih).toBe(-120);
    expect(ayamStok.jumlah_beli).toBe(120);
    expect(ayamStok.status_stok).toBe("kritis");
  });

  it("menghitung kapasitas dapur dan mendeteksi bentrok jadwal pada 300 porsi", () => {
    const db = createInitialSeedData();
    const pesananB = db.pesanan.find((p) => p.id === "pesanan-b")!;
    pesananB.jumlah_porsi += 50; // 300 porsi = 6 batch * 45 menit = 270 menit

    const kapNormal = cekKapasitas(db.pesanan, db.menu, DEMO_TANGGAL_SABTU, 300);
    expect(kapNormal.total_porsi).toBe(300);
    expect(kapNormal.total_batch).toBe(6);
    expect(kapNormal.total_menit_masak).toBe(270);
    expect(kapNormal.bentrok_jadwal).toBe(false);

    // Jika jendela waktu dapur diperketat ke 240 menit (4 jam), harus terdeteksi bentrok
    const kapKetat = cekKapasitas(db.pesanan, db.menu, DEMO_TANGGAL_SABTU, 240);
    expect(kapKetat.bentrok_jadwal).toBe(true);
    expect(kapKetat.peringatan.length).toBeGreaterThan(0);
  });

  it("menemukan semua pesanan aktif A, B, C terdampak kenaikan harga ayam", () => {
    const db = createInitialSeedData();
    const terdampak = cariTerdampak(db.pesanan, db.resep, {
      bahanId: "bahan-ayam",
      tanggal: DEMO_TANGGAL_SABTU,
    });

    expect(terdampak.map((p) => p.id)).toEqual([
      "pesanan-a",
      "pesanan-b",
      "pesanan-c",
    ]);
  });

  it("menghasilkan 3 opsi penyelamatan yang akurat untuk Pesanan A saat ayam Rp10.000", () => {
    const db = createInitialSeedData();
    const ayam = db.bahan.find((b) => b.id === "bahan-ayam")!;
    ayam.harga_satuan = 10000;

    const pesananA = db.pesanan.find((p) => p.id === "pesanan-a")!;
    const opsi = simulasiOpsi(pesananA, db.menu, db.resep, db.bahan, 20);

    expect(opsi).toHaveLength(3);

    // Opsi A: Naikkan harga ke Rp27.500 (Margin 20%)
    expect(opsi[0].kode).toBe("A");
    expect(opsi[0].harga_jual_baru).toBe(27500);
    expect(opsi[0].hpp_baru_per_porsi).toBe(22000);
    expect(opsi[0].margin_baru_persen).toBe(20);

    // Opsi B: Ganti lauk Telur-Tempe (HPP Rp18.000, Margin 28%)
    expect(opsi[1].kode).toBe("B");
    expect(opsi[1].hpp_baru_per_porsi).toBe(18000);
    expect(opsi[1].margin_baru_persen).toBe(28);

    // Opsi C: Potongan ayam lebih kecil (HPP Rp20.000, Margin 20%)
    expect(opsi[2].kode).toBe("C");
    expect(opsi[2].hpp_baru_per_porsi).toBe(20000);
    expect(opsi[2].margin_baru_persen).toBe(20);
  });

  it("menolak terapkan_rencana di server jika Gerbang 2 atau Gerbang 3 belum disetujui", () => {
    const rencana: Rencana = {
      id: "rencana-test",
      versi_draf: 2,
      tanggal: DEMO_TANGGAL_SABTU,
      jadwal_masak_json: [],
      daftar_belanja_json: [],
      ringkasan_biaya_json: {
        total_porsi: 300,
        total_pendapatan: 7875000,
        total_hpp: 6600000,
        hpp_per_porsi_rata: 22000,
        margin_rupiah: 1275000,
        margin_persen: 16.19,
        target_margin_persen: 20,
        memenuhi_target: false,
        butuh_persetujuan_pelanggan: true,
      },
      status: "draf",
    };

    // Tanpa approval sama sekali -> ditolak Gerbang 2
    const res1 = validateApprovalGates(rencana, []);
    expect(res1.valid).toBe(false);
    expect(res1.error).toContain("Gerbang 2");

    // Approval versi_draf lama (versi 1) -> ditolak Gerbang 2
    const oldApproval: Approval = {
      id: "app-old",
      rencana_id: "rencana-test",
      versi_draf: 1,
      gerbang: 2,
      status: "disetujui",
      catatan_pemilik: "",
      disetujui_pelanggan_at: null,
      created_at: new Date().toISOString(),
    };
    const res2 = validateApprovalGates(rencana, [oldApproval]);
    expect(res2.valid).toBe(false);

    // Gerbang 2 valid, tapi Gerbang 3 belum -> ditolak Gerbang 3
    const gate2Approval: Approval = {
      id: "app-g2",
      rencana_id: "rencana-test",
      versi_draf: 2,
      gerbang: 2,
      status: "disetujui",
      catatan_pemilik: "Setuju opsi A",
      disetujui_pelanggan_at: null,
      created_at: new Date().toISOString(),
    };
    const res3 = validateApprovalGates(rencana, [gate2Approval]);
    expect(res3.valid).toBe(false);
    expect(res3.error).toContain("Gerbang 3");

    // Gerbang 2 dan Gerbang 3 lengkap -> valid!
    const gate3Approval: Approval = {
      id: "app-g3",
      rencana_id: "rencana-test",
      versi_draf: 2,
      gerbang: 3,
      status: "disetujui",
      catatan_pemilik: "Pelanggan setuju via WA",
      disetujui_pelanggan_at: new Date().toISOString(),
      created_at: new Date().toISOString(),
    };
    const res4 = validateApprovalGates(rencana, [gate2Approval, gate3Approval]);
    expect(res4.valid).toBe(true);
  });
});
