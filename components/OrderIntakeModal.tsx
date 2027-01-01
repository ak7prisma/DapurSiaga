"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Loader2, MessageSquareText, Sparkles, X } from "lucide-react";
import type { Menu } from "@/lib/types";
import { DEMO_TANGGAL_SABTU } from "@/lib/seed-data";

interface OrderIntakeModalProps {
  open: boolean;
  onClose: () => void;
  menuList: Menu[];
  onOrderConfirmed: () => Promise<void>;
}

const SAMPLE_CHAT =
  "Halo kak, saya Bu Sari dari Sekolah Harapan mau pesan 80 porsi Nasi Kotak Ayam untuk hari Sabtu @25.000 ya. Kirim jam 10 pagi.";

export function OrderIntakeModal({
  open,
  onClose,
  menuList,
  onOrderConfirmed,
}: OrderIntakeModalProps) {
  const [chatText, setChatText] = useState(SAMPLE_CHAT);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [manualMode, setManualMode] = useState(false);

  // Gerbang 1 Verification State
  const [gate1Data, setGate1Data] = useState<{
    nama_pelanggan: string;
    menu_id: string;
    jumlah_porsi: number;
    tanggal_kirim: string;
    harga_jual_per_porsi: number;
    catatan: string;
    sumber_parser?: string;
    margin_persen_baru?: number;
    stok_kritis_count?: number;
  } | null>(null);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  async function handleParseChat() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/agent/intake", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chat_text: chatText }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal membaca pesanan");

      setGate1Data({
        nama_pelanggan: data.preview_order.nama_pelanggan,
        menu_id: data.preview_order.menu_id,
        jumlah_porsi: data.preview_order.jumlah_porsi,
        tanggal_kirim: data.preview_order.tanggal_kirim,
        harga_jual_per_porsi: data.preview_order.harga_jual_per_porsi,
        catatan: data.preview_order.catatan,
        sumber_parser: data.parsed_order.sumber_parser,
        margin_persen_baru: data.dampak_biaya.margin_persen,
        stok_kritis_count: data.dampak_stok.bahan_kritis.length,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Terjadi kesalahan");
    } finally {
      setLoading(false);
    }
  }

  function handleOpenManual() {
    setManualMode(true);
    const defaultMenu = menuList[0];
    setGate1Data({
      nama_pelanggan: "Pelanggan Baru",
      menu_id: defaultMenu?.id ?? "menu-ayam",
      jumlah_porsi: 50,
      tanggal_kirim: DEMO_TANGGAL_SABTU,
      harga_jual_per_porsi: defaultMenu?.harga_default ?? 25000,
      catatan: "Input manual pemilik",
      sumber_parser: "fallback_deterministik",
    });
  }

  async function handleConfirmGate1(e: React.FormEvent) {
    e.preventDefault();
    if (!gate1Data) return;
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/agent/confirm-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nama_pelanggan: gate1Data.nama_pelanggan,
          menu_id: gate1Data.menu_id,
          jumlah_porsi: Number(gate1Data.jumlah_porsi),
          tanggal_kirim: gate1Data.tanggal_kirim,
          harga_jual_per_porsi: Number(gate1Data.harga_jual_per_porsi),
          catatan: gate1Data.catatan,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal menyimpan pesanan");

      await onOrderConfirmed();
      setGate1Data(null);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal konfirmasi pesanan");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="intake-modal-title"
    >
      <div className="w-full max-w-xl rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden max-h-[92vh] flex flex-col">
        <div className="flex items-center justify-between bg-[#26096C] px-5 py-4 text-white">
          <div className="flex items-center gap-2.5">
            <MessageSquareText className="h-5 w-5 text-[#F95B19]" aria-hidden="true" />
            <div>
              <h2 id="intake-modal-title" className="text-base font-bold text-white">
                Input Pesanan dari Chat
              </h2>
              <p className="text-xs text-indigo-200">
                Tool <code className="font-mono">baca_pesanan</code> + Gerbang 1
                Verifikasi Pemilik
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-indigo-100 hover:bg-[#1A064D] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            <X className="h-5 w-5" aria-hidden="true" />
            <span className="sr-only">Tutup modal input pesanan</span>
          </button>
        </div>

        <div className="overflow-y-auto p-5 space-y-4">
          {error ? (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-[#EF4444]"
            >
              {error}
            </div>
          ) : null}

          {!manualMode && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <label className="text-sm font-semibold text-[#1E1B4B]">
                  Tempel Pesan WhatsApp Pelanggan
                </label>
                <button
                  type="button"
                  onClick={handleOpenManual}
                  className="text-xs font-semibold text-[#26096C] underline hover:text-[#F95B19]"
                >
                  Mode Fallback Manual
                </button>
              </div>
              <textarea
                rows={3}
                value={chatText}
                onChange={(e) => setChatText(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-[#1E1B4B] focus:border-[#26096C] focus:outline-none"
                placeholder="Contoh: Pesan 100 porsi Nasi Kotak Ayam untuk Sabtu..."
              />
              <button
                type="button"
                disabled={loading || !chatText.trim()}
                onClick={handleParseChat}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#26096C] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#1A064D] disabled:opacity-50 transition-colors"
              >
                {loading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Sparkles className="h-4 w-4 text-[#F95B19]" />
                )}
                {loading
                  ? "Mengekstrak & Menghitung Dampak..."
                  : "Ekstrak Pesanan & Cek Dampak"}
              </button>
            </div>
          )}

          {gate1Data && (
            <form
              onSubmit={handleConfirmGate1}
              className="space-y-4 rounded-xl border-2 border-[#F95B19] bg-[#FFF2EC]/50 p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F95B19] px-3 py-1 text-xs font-bold text-white">
                  Gerbang 1: Verifikasi Pemilik
                </span>
                {gate1Data.sumber_parser && (
                  <span className="text-xs font-mono text-slate-600">
                    Parser: {gate1Data.sumber_parser}
                  </span>
                )}
              </div>

              {gate1Data.margin_persen_baru !== undefined && (
                <div className="grid grid-cols-2 gap-2 rounded-lg bg-white p-3 border border-orange-200 text-xs">
                  <div>
                    <span className="text-slate-500">Proyeksi Margin Total:</span>{" "}
                    <strong className="font-mono text-[#1E1B4B]">
                      {gate1Data.margin_persen_baru}%
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-500">Bahan Stok Kritis:</span>{" "}
                    <strong className="font-mono text-[#F95B19]">
                      {gate1Data.stok_kritis_count} item
                    </strong>
                  </div>
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-[#1E1B4B] mb-1">
                    Nama Pelanggan
                  </label>
                  <input
                    type="text"
                    required
                    value={gate1Data.nama_pelanggan}
                    onChange={(e) =>
                      setGate1Data({ ...gate1Data, nama_pelanggan: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#1E1B4B]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#1E1B4B] mb-1">
                    Menu Katering
                  </label>
                  <select
                    value={gate1Data.menu_id}
                    onChange={(e) =>
                      setGate1Data({ ...gate1Data, menu_id: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#1E1B4B]"
                  >
                    {menuList.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.nama}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#1E1B4B] mb-1">
                    Jumlah Porsi
                  </label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={gate1Data.jumlah_porsi}
                    onChange={(e) =>
                      setGate1Data({
                        ...gate1Data,
                        jumlah_porsi: Number(e.target.value),
                      })
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono text-[#1E1B4B]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#1E1B4B] mb-1">
                    Harga Jual / Porsi (Rp)
                  </label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={gate1Data.harga_jual_per_porsi}
                    onChange={(e) =>
                      setGate1Data({
                        ...gate1Data,
                        harga_jual_per_porsi: Number(e.target.value),
                      })
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono text-[#1E1B4B]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#1E1B4B] mb-1">
                    Tanggal Kirim
                  </label>
                  <input
                    type="date"
                    required
                    value={gate1Data.tanggal_kirim}
                    onChange={(e) =>
                      setGate1Data({ ...gate1Data, tanggal_kirim: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono text-[#1E1B4B]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#1E1B4B] mb-1">
                    Catatan
                  </label>
                  <input
                    type="text"
                    value={gate1Data.catatan}
                    onChange={(e) =>
                      setGate1Data({ ...gate1Data, catatan: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#1E1B4B]"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={saving}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#10B981] px-4 py-2.5 text-sm font-bold text-white hover:bg-emerald-600 disabled:opacity-50 transition-colors"
              >
                {saving ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="h-4 w-4" />
                )}
                Konfirmasi &amp; Kunci Pesanan (Gerbang 1)
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
