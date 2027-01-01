"use client";

import { useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Loader2,
  ShieldCheck,
  Sparkles,
  XCircle,
  Zap,
} from "lucide-react";
import type { Bahan, Pesanan, Rencana, RescueOption } from "@/lib/types";

interface ShockResult {
  session_id: string;
  gerbang: number;
  shock_summary: {
    bahan_nama: string;
    harga_lama: number;
    harga_baru: number;
    tambahan_porsi: number;
  };
  pesanan_terdampak: Pesanan[];
  target_pesanan: Pesanan;
  kondisi_setelah_shock: {
    biaya: {
      total_porsi: number;
      hpp_per_porsi_rata: number;
      margin_persen: number;
      memenuhi_target: boolean;
    };
    stok: {
      bahan_kritis: Array<{
        nama_bahan: string;
        stok_bersih: number;
        jumlah_beli: number;
        satuan: string;
      }>;
    };
    kapasitas: {
      total_batch: number;
      total_menit_masak: number;
      beban_dapur_persen: number;
      bentrok_jadwal: boolean;
    };
  };
  opsi_penyelamatan: RescueOption[];
  whatsapp_drafts: Record<string, string>;
  rencana_draf: Rencana;
}

interface ShockRescueSectionProps {
  bahanList: Bahan[];
  pesananList: Pesanan[];
  onRefresh: () => Promise<void>;
  onOpenTrace: () => void;
}

export function ShockRescueSection({
  bahanList,
  pesananList,
  onRefresh,
  onOpenTrace,
}: ShockRescueSectionProps) {
  const [bahanId, setBahanId] = useState("bahan-ayam");
  const [hargaBaru, setHargaBaru] = useState(10000);
  const [pesananIdTambah, setPesananIdTambah] = useState("pesanan-b");
  const [tambahanPorsi, setTambahanPorsi] = useState(50);

  const [loadingShock, setLoadingShock] = useState(false);
  const [loadingApprove, setLoadingApprove] = useState(false);
  const [shockResult, setShockResult] = useState<ShockResult | null>(null);
  const [selectedOpsiId, setSelectedOpsiId] = useState<string>("opsi_a");
  const [pelangganSetuju, setPelangganSetuju] = useState(false);
  const [copiedWa, setCopiedWa] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{
    type: "success" | "error" | "warning";
    text: string;
  } | null>(null);

  async function triggerShock(custom?: {
    bahanId: string;
    hargaBaru: number;
    pesananIdTambah: string;
    tambahanPorsi: number;
  }) {
    setLoadingShock(true);
    setStatusMessage(null);
    setPelangganSetuju(false);

    const payload = custom ?? {
      bahanId,
      hargaBaru: Number(hargaBaru),
      pesananIdTambah,
      tambahanPorsi: Number(tambahanPorsi),
    };

    try {
      const res = await fetch("/api/agent/shock", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bahan_id: payload.bahanId,
          harga_baru: payload.hargaBaru,
          pesanan_id_tambah: payload.pesananIdTambah,
          tambahan_porsi: payload.tambahanPorsi,
          target_pesanan_id: "pesanan-a",
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal simulasi shock");

      setShockResult(data);
      setSelectedOpsiId(data.opsi_penyelamatan?.[0]?.id ?? "opsi_a");
      await onRefresh();
    } catch (err) {
      setStatusMessage({
        type: "error",
        text: err instanceof Error ? err.message : "Terjadi kesalahan",
      });
    } finally {
      setLoadingShock(false);
    }
  }

  async function handleDecision(keputusan: "disetujui" | "ditolak") {
    if (!shockResult) return;
    setLoadingApprove(true);
    setStatusMessage(null);

    const opsiTerpilih = shockResult.opsi_penyelamatan.find(
      (o) => o.id === selectedOpsiId
    );

    try {
      const res = await fetch("/api/agent/approve", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          rencana_id: shockResult.rencana_draf.id,
          opsi_terpilih: opsiTerpilih,
          pesanan_target_id: shockResult.target_pesanan.id,
          keputusan,
          catatan_pemilik:
            keputusan === "disetujui"
              ? `Disetujui: ${opsiTerpilih?.judul}`
              : "Ditolak oleh pemilik",
          pelanggan_sudah_setuju: pelangganSetuju,
        }),
      });
      const data = await res.json();

      if (res.status === 409) {
        setStatusMessage({
          type: "warning",
          text:
            data.error ||
            "Gerbang 3: Centang konfirmasi persetujuan pelanggan terlebih dahulu.",
        });
        await onRefresh();
        return;
      }

      if (!res.ok) {
        throw new Error(data.error || "Gagal memproses persetujuan");
      }

      if (keputusan === "ditolak") {
        setStatusMessage({
          type: "warning",
          text: "Rencana penyelamatan ditolak dan draf dibatalkan.",
        });
        setShockResult(null);
      } else {
        setStatusMessage({
          type: "success",
          text: `Rencana berhasil diterapkan! Jadwal masak, daftar belanja, dan Invoice DP telah diperbarui.`,
        });
        setShockResult(null);
      }

      await onRefresh();
    } catch (err) {
      setStatusMessage({
        type: "error",
        text: err instanceof Error ? err.message : "Gagal memproses keputusan",
      });
    } finally {
      setLoadingApprove(false);
    }
  }

  const selectedOpsi = shockResult?.opsi_penyelamatan.find(
    (o) => o.id === selectedOpsiId
  );
  const waText = shockResult?.whatsapp_drafts[selectedOpsiId] ?? "";

  function handleCopyWa() {
    if (!waText) return;
    navigator.clipboard.writeText(waText);
    setCopiedWa(true);
    setTimeout(() => setCopiedWa(false), 2000);
  }

  return (
    <div className="space-y-6">
      {/* Trigger Panel */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-[#FFF2EC] px-3 py-1 text-xs font-bold text-[#F95B19] mb-2">
              <Zap className="h-3.5 w-3.5" />
              Deteksi Dampak &amp; Simulasi Penyelamatan
            </div>
            <h2 className="text-lg font-bold text-[#1E1B4B]">
              Simulasi Perubahan Mendadak (Shock)
            </h2>
            <p className="text-sm text-[#475569]">
              Uji ketahanan margin dapur saat harga bahan baku melonjak atau
              pelanggan menambah porsi mendadak.
            </p>
          </div>

          <button
            type="button"
            disabled={loadingShock}
            onClick={() =>
              triggerShock({
                bahanId: "bahan-ayam",
                hargaBaru: 10000,
                pesananIdTambah: "pesanan-b",
                tambahanPorsi: 50,
              })
            }
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-[#F95B19] px-4 py-3 text-sm font-bold text-white shadow-sm hover:bg-orange-600 disabled:opacity-50 transition-colors"
          >
            {loadingShock ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Sparkles className="h-4 w-4" />
            )}
            Jalankan Skenario Demo (Ayam Rp10rb + 50 Porsi)
          </button>
        </div>

        <div className="mt-5 grid gap-3 border-t border-slate-100 pt-4 sm:grid-cols-2 lg:grid-cols-5">
          <div>
            <label className="block text-xs font-semibold text-[#1E1B4B] mb-1">
              Bahan Terdampak
            </label>
            <select
              value={bahanId}
              onChange={(e) => setBahanId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#1E1B4B]"
            >
              {bahanList.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.nama} (Rp{b.harga_satuan.toLocaleString("id-ID")})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#1E1B4B] mb-1">
              Harga Baru (Rp)
            </label>
            <input
              type="number"
              value={hargaBaru}
              onChange={(e) => setHargaBaru(Number(e.target.value))}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono text-[#1E1B4B]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#1E1B4B] mb-1">
              Pesanan Tambah Porsi
            </label>
            <select
              value={pesananIdTambah}
              onChange={(e) => setPesananIdTambah(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#1E1B4B]"
            >
              {pesananList.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nama_pelanggan} ({p.jumlah_porsi} porsi)
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#1E1B4B] mb-1">
              Tambahan Porsi
            </label>
            <input
              type="number"
              min={0}
              value={tambahanPorsi}
              onChange={(e) => setTambahanPorsi(Number(e.target.value))}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono text-[#1E1B4B]"
            />
          </div>
          <div className="flex items-end">
            <button
              type="button"
              disabled={loadingShock}
              onClick={() => triggerShock()}
              className="w-full rounded-lg bg-[#26096C] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1A064D] disabled:opacity-50 transition-colors"
            >
              Analisis Kustom
            </button>
          </div>
        </div>
      </section>

      {statusMessage ? (
        <div
          role={statusMessage.type === "error" ? "alert" : "status"}
          aria-live="polite"
          className={`rounded-xl border px-4 py-3.5 text-sm font-medium flex items-center justify-between gap-3 ${
            statusMessage.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-[#10B981]"
              : statusMessage.type === "warning"
              ? "border-orange-200 bg-[#FFF2EC] text-[#F95B19]"
              : "border-red-200 bg-red-50 text-[#EF4444]"
          }`}
        >
          <span>{statusMessage.text}</span>
          <button
            type="button"
            onClick={onOpenTrace}
            className="shrink-0 min-h-9 px-2 text-xs font-bold underline focus-visible:outline-2 focus-visible:outline-[#26096C]"
          >
            Lihat Jejak Agen
          </button>
        </div>
      ) : null}

      {/* Pusat Persetujuan (Gerbang 2 & Gerbang 3) */}
      {shockResult && (
        <section className="rounded-2xl border-2 border-[#F95B19] bg-white p-5 shadow-md space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div>
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-full bg-[#F95B19] px-3 py-1 text-xs font-bold text-white">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  Butuh Persetujuan (Gerbang 2)
                </span>
                <span className="text-xs font-mono text-slate-500">
                  Draf v{shockResult.rencana_draf.versi_draf}
                </span>
              </div>
              <h3 className="mt-2 text-lg font-bold text-[#1E1B4B]">
                Dampak Perubahan: {shockResult.shock_summary.bahan_nama} Rp
                {shockResult.shock_summary.harga_lama.toLocaleString("id-ID")} → Rp
                {shockResult.shock_summary.harga_baru.toLocaleString("id-ID")}
                {shockResult.shock_summary.tambahan_porsi > 0
                  ? ` & +${shockResult.shock_summary.tambahan_porsi} porsi`
                  : ""}
              </h3>
            </div>
            <button
              type="button"
              onClick={onOpenTrace}
              className="rounded-lg border border-[#26096C] px-3 py-1.5 text-xs font-semibold text-[#26096C] hover:bg-indigo-50"
            >
              Inspeksi Jejak Agen
            </button>
          </div>

          {/* Perbandingan Sebelum vs Sesudah */}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl bg-[#FFF2EC] p-3.5 border border-orange-200">
              <div className="text-xs font-semibold text-[#475569]">
                Margin Setelah Shock
              </div>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="text-2xl font-extrabold font-mono text-[#EF4444]">
                  {shockResult.kondisi_setelah_shock.biaya.margin_persen}%
                </span>
                <span className="text-xs text-slate-500 line-through font-mono">
                  24%
                </span>
              </div>
              <div className="mt-1 text-[11px] font-semibold text-[#EF4444]">
                Di bawah target minimal 20%
              </div>
            </div>

            <div className="rounded-xl bg-[#F8FAFC] p-3.5 border border-slate-200">
              <div className="text-xs font-semibold text-[#475569]">
                HPP Rata-rata / Porsi
              </div>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="text-2xl font-extrabold font-mono text-[#1E1B4B]">
                  Rp
                  {shockResult.kondisi_setelah_shock.biaya.hpp_per_porsi_rata.toLocaleString(
                    "id-ID"
                  )}
                </span>
              </div>
              <div className="mt-1 text-[11px] text-slate-500">
                Naik dari Rp19.000/porsi
              </div>
            </div>

            <div className="rounded-xl bg-[#F8FAFC] p-3.5 border border-slate-200">
              <div className="text-xs font-semibold text-[#475569]">
                Pesanan Terdampak
              </div>
              <div className="mt-1 text-2xl font-extrabold font-mono text-[#F95B19]">
                {shockResult.pesanan_terdampak.length} Pesanan
              </div>
              <div className="mt-1 text-[11px] text-slate-500">
                Total {shockResult.kondisi_setelah_shock.biaya.total_porsi} porsi aktif
              </div>
            </div>

            <div className="rounded-xl bg-[#F8FAFC] p-3.5 border border-slate-200">
              <div className="text-xs font-semibold text-[#475569]">
                Kapasitas &amp; Stok
              </div>
              <div className="mt-1 text-2xl font-extrabold font-mono text-[#1E1B4B]">
                {shockResult.kondisi_setelah_shock.kapasitas.total_batch} Batch
              </div>
              <div className="mt-1 text-[11px] text-[#F95B19] font-semibold">
                {shockResult.kondisi_setelah_shock.stok.bahan_kritis.length} bahan
                kurang stok
              </div>
            </div>
          </div>

          {/* 3 Kartu Opsi Penyelamatan */}
          <div>
            <h4 className="text-sm font-bold text-[#1E1B4B] mb-3">
              Pilih 1 dari 3 Opsi Penyelamatan untuk{" "}
              <span className="text-[#26096C]">
                {shockResult.target_pesanan.nama_pelanggan}
              </span>
              :
            </h4>
            <div className="grid gap-3 lg:grid-cols-3">
              {shockResult.opsi_penyelamatan.map((opsi) => {
                const isSelected = selectedOpsiId === opsi.id;
                const marginOk = opsi.margin_baru_persen >= 20;

                return (
                  <button
                    key={opsi.id}
                    type="button"
                    onClick={() => setSelectedOpsiId(opsi.id)}
                    className={`text-left rounded-xl border-2 p-4 transition-all flex flex-col justify-between ${
                      isSelected
                        ? "border-[#26096C] bg-indigo-50/40 shadow-sm"
                        : "border-slate-200 bg-white hover:border-slate-300"
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <span className="inline-flex items-center rounded-md bg-[#26096C] px-2 py-0.5 text-xs font-bold text-white font-mono">
                          Opsi {opsi.kode}
                        </span>
                        <span
                          className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold font-mono ${
                            marginOk
                              ? "bg-emerald-100 text-[#10B981]"
                              : "bg-amber-100 text-[#F59E0B]"
                          }`}
                        >
                          Margin {opsi.margin_baru_persen}%
                        </span>
                      </div>
                      <h5 className="text-sm font-bold text-[#1E1B4B]">
                        {opsi.judul}
                      </h5>
                      <p className="mt-1.5 text-xs text-[#475569] leading-relaxed">
                        {opsi.deskripsi}
                      </p>
                    </div>

                    <div className="mt-4 space-y-1.5 border-t border-slate-100 pt-3 text-xs">
                      <div className="flex justify-between">
                        <span className="text-slate-500">HPP Baru:</span>
                        <span className="font-mono font-bold text-[#1E1B4B]">
                          Rp{opsi.hpp_baru_per_porsi.toLocaleString("id-ID")}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">Harga Jual:</span>
                        <span className="font-mono font-bold text-[#26096C]">
                          Rp{opsi.harga_jual_baru.toLocaleString("id-ID")}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-600 pt-1">
                        • {opsi.dampak_stok}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Gerbang 3: Persetujuan Pelanggan */}
          {selectedOpsi?.perlu_persetujuan_pelanggan && (
            <div className="rounded-xl border border-indigo-200 bg-indigo-50/50 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-5 w-5 text-[#26096C]" />
                  <div>
                    <h5 className="text-sm font-bold text-[#1E1B4B]">
                      Gerbang 3: Konfirmasi Persetujuan Pelanggan
                    </h5>
                    <p className="text-xs text-[#475569]">
                      Pesanan berstatus <code className="font-mono">terkunci</code>{" "}
                      membutuhkan persetujuan pelanggan sebelum rencana diterapkan.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleCopyWa}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-white border border-slate-300 px-3 py-1.5 text-xs font-semibold text-[#1E1B4B] hover:bg-slate-50"
                >
                  {copiedWa ? (
                    <Check className="h-3.5 w-3.5 text-[#10B981]" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  {copiedWa ? "Tersalin!" : "Salin Draf WhatsApp"}
                </button>
              </div>

              <pre className="whitespace-pre-wrap rounded-lg bg-white border border-slate-200 p-3 text-xs text-[#475569] font-sans leading-relaxed">
                {waText}
              </pre>

              <label className="flex items-center gap-2.5 cursor-pointer select-none pt-1">
                <input
                  type="checkbox"
                  checked={pelangganSetuju}
                  onChange={(e) => setPelangganSetuju(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-[#26096C] focus:ring-[#26096C]"
                />
                <span className="text-sm font-bold text-[#1E1B4B]">
                  Pelanggan Sudah Setuju (Konfirmasi Gerbang 3)
                </span>
              </label>
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end pt-2">
            <button
              type="button"
              disabled={loadingApprove}
              onClick={() => handleDecision("ditolak")}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-red-300 bg-white px-5 py-2.5 text-sm font-bold text-[#EF4444] hover:bg-red-50 disabled:opacity-50"
            >
              <XCircle className="h-4 w-4" />
              Tolak Rencana
            </button>
            <button
              type="button"
              disabled={loadingApprove}
              onClick={() => handleDecision("disetujui")}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#10B981] px-6 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-emerald-600 disabled:opacity-50"
            >
              {loadingApprove ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <CheckCircle2 className="h-4 w-4" />
              )}
              Setujui &amp; Terapkan Rencana
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
