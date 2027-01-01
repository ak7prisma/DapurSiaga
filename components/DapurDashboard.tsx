"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Activity,
  AlertCircle,
  CalendarClock,
  Check,
  ChefHat,
  ClipboardList,
  Copy,
  Database,
  FileDown,
  LayoutDashboard,
  MessageSquarePlus,
  Package,
  RotateCcw,
  ShieldAlert,
  TrendingUp,
  Zap,
} from "lucide-react";
import type {
  AgentLog,
  Approval,
  Bahan,
  Menu,
  Pesanan,
  Rencana,
} from "@/lib/types";
import type { CekKapasitasResult, CekStokResult, HitungBiayaResult } from "@/lib/deterministic";
import { AgentTracePanel } from "./AgentTracePanel";
import { OrderIntakeModal } from "./OrderIntakeModal";
import { ShockRescueSection } from "./ShockRescueSection";

interface DashboardPayload {
  menu: Menu[];
  bahan: Bahan[];
  pesanan: Pesanan[];
  rencana: Rencana[];
  approvals: Approval[];
  agent_log: AgentLog[];
  ringkasan: {
    biaya: HitungBiayaResult;
    stok: CekStokResult;
    kapasitas: CekKapasitasResult;
  };
  config: {
    gemini_configured: boolean;
    supabase_configured: boolean;
  };
}

type ActiveTab = "dasbor" | "persetujuan" | "jadwal" | "data";

export function DapurDashboard() {
  const [data, setData] = useState<DashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [resetting, setResetting] = useState(false);
  const [activeTab, setActiveTab] = useState<ActiveTab>("dasbor");
  const [traceOpen, setTraceOpen] = useState(false);
  const [intakeOpen, setIntakeOpen] = useState(false);
  const [copiedOrderId, setCopiedOrderId] = useState<string | null>(null);

  // Edit Bahan inline state
  const [editingBahanId, setEditingBahanId] = useState<string | null>(null);
  const [editHarga, setEditHarga] = useState<number>(0);
  const [editStok, setEditStok] = useState<number>(0);

  const fetchDashboard = useCallback(async () => {
    try {
      const res = await fetch("/api/dashboard", { cache: "no-store" });
      if (!res.ok) throw new Error("Gagal memuat dasbor");
      const json = (await res.json()) as DashboardPayload;
      setData(json);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchDashboard();
  }, [fetchDashboard]);

  async function handleResetDemo() {
    setResetting(true);
    try {
      await fetch("/api/demo/reset", { method: "POST" });
      await fetchDashboard();
    } finally {
      setResetting(false);
    }
  }

  async function handleDownloadInvoice(pesananId: string) {
    const res = await fetch(`/api/dokumen?pesanan_id=${encodeURIComponent(pesananId)}`);
    const doc = await res.json();
    if (doc?.pdf_data_uri) {
      const link = document.createElement("a");
      link.href = doc.pdf_data_uri;
      link.download = `${doc.invoice_nomor || "Invoice-DP"}.pdf`;
      link.click();
    }
  }

  async function handleCopyWaOrder(pesananId: string) {
    const res = await fetch(`/api/dokumen?pesanan_id=${encodeURIComponent(pesananId)}`);
    const doc = await res.json();
    if (doc?.whatsapp_draft) {
      navigator.clipboard.writeText(doc.whatsapp_draft);
      setCopiedOrderId(pesananId);
      setTimeout(() => setCopiedOrderId(null), 2000);
    }
  }

  async function handleSaveBahan(id: string) {
    await fetch("/api/data/bahan", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id,
        harga_satuan: Number(editHarga),
        stok_tersedia: Number(editStok),
      }),
    });
    setEditingBahanId(null);
    await fetchDashboard();
  }

  if (loading || !data) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F8FAFC]">
        <div className="text-center space-y-2">
          <ChefHat className="mx-auto h-10 w-10 text-[#26096C] animate-pulse" />
          <p className="text-sm font-semibold text-[#1E1B4B]">
            Memuat DapurSiaga...
          </p>
        </div>
      </div>
    );
  }

  const { biaya, stok, kapasitas } = data.ringkasan;
  const approvedPlan = [...data.rencana]
    .reverse()
    .find((r) => r.status === "disetujui");
  const hasTerdampak = data.pesanan.some((p) => p.status === "terdampak");

  const marginColor =
    biaya.margin_persen >= 20
      ? "text-[#10B981]"
      : biaya.margin_persen >= 15
      ? "text-[#F59E0B]"
      : "text-[#EF4444]";

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC]">
      {/* Header */}
      <header className="sticky top-0 z-30 bg-[#26096C] text-white shadow-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/10 border border-white/15">
              <ChefHat className="h-6 w-6 text-[#F95B19]" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-extrabold tracking-tight text-white">
                  DapurSiaga
                </h1>
                <span className="hidden sm:inline-flex rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-100">
                  {data.config.gemini_configured
                    ? "Gemini AI + Deterministik"
                    : "Mode Fallback Deterministik"}
                </span>
                <span
                  className={`hidden md:inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                    data.config.supabase_configured
                      ? "bg-emerald-500/20 text-emerald-200 border border-emerald-400/30"
                      : "bg-amber-500/20 text-amber-200 border border-amber-400/30"
                  }`}
                >
                  {data.config.supabase_configured
                    ? "Supabase PostgreSQL"
                    : "Local JSON Fallback"}
                </span>
              </div>
              <p className="text-xs text-indigo-200">
                Agen Penyelamat Pesanan &amp; Margin Katering
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setTraceOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#1A064D] border border-indigo-400/30 px-3 py-2 text-xs font-bold text-white hover:bg-indigo-900 transition-colors"
            >
              <Activity className="h-4 w-4 text-[#F95B19]" />
              <span className="hidden sm:inline">Jejak Agen</span>
              <span className="rounded-full bg-[#F95B19] px-1.5 py-0.2 text-[10px] font-mono">
                {data.agent_log.length}
              </span>
            </button>

            <button
              type="button"
              disabled={resetting}
              onClick={handleResetDemo}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-3 py-2 text-xs font-bold text-white hover:bg-white/20 disabled:opacity-50 transition-colors"
              title="Kembalikan database ke skenario awal demo Sabtu"
            >
              <RotateCcw
                className={`h-4 w-4 ${resetting ? "animate-spin" : ""}`}
              />
              <span className="hidden sm:inline">Reset Demo</span>
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <nav className="mx-auto flex max-w-7xl gap-1 overflow-x-auto px-4 pb-2 sm:px-6">
          {[
            { id: "dasbor", label: "Dasbor Dapur", icon: LayoutDashboard },
            {
              id: "persetujuan",
              label: "Pusat Persetujuan",
              icon: ShieldAlert,
              badge: hasTerdampak ? "!" : undefined,
            },
            { id: "jadwal", label: "Jadwal & Belanja", icon: CalendarClock },
            { id: "data", label: "Data Dasar", icon: Database },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id as ActiveTab)}
                className={`inline-flex shrink-0 items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-bold transition-colors ${
                  active
                    ? "bg-white text-[#26096C]"
                    : "text-indigo-100 hover:bg-[#1A064D]"
                }`}
              >
                <Icon className="h-4 w-4" />
                {tab.label}
                {tab.badge && (
                  <span className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-[#F95B19] text-[10px] font-bold text-white">
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 space-y-6">
        {/* Alert Banner if Margin Below Target */}
        {!biaya.memenuhi_target && (
          <div className="flex flex-col gap-3 rounded-2xl border-2 border-[#F95B19] bg-[#FFF2EC] p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <AlertCircle className="h-5 w-5 shrink-0 text-[#F95B19] mt-0.5" />
              <div>
                <h2 className="text-sm font-bold text-[#1E1B4B]">
                  Peringatan Margin: {biaya.margin_persen}% (Target Minimal 20%)
                </h2>
                <p className="text-xs text-[#475569]">
                  Terdapat pesanan terdampak kenaikan harga bahan. Buka Pusat
                  Persetujuan untuk memilih opsi penyelamatan.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setActiveTab("persetujuan")}
              className="shrink-0 rounded-xl bg-[#F95B19] px-4 py-2 text-xs font-bold text-white hover:bg-orange-600"
            >
              Buka Pusat Persetujuan
            </button>
          </div>
        )}

        {activeTab === "dasbor" && (
          <div className="space-y-6">
            {/* KPI Cards */}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                <div className="flex items-center justify-between text-xs font-semibold text-[#475569]">
                  <span>Total Pesanan Aktif</span>
                  <ClipboardList className="h-4 w-4 text-[#26096C]" />
                </div>
                <div className="mt-2 text-2xl font-extrabold font-mono text-[#1E1B4B]">
                  {biaya.total_porsi} Porsi
                </div>
                <div className="mt-1 text-xs text-slate-500">
                  {data.pesanan.length} pesanan terjadwal
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                <div className="flex items-center justify-between text-xs font-semibold text-[#475569]">
                  <span>Margin Rata-Rata</span>
                  <TrendingUp className="h-4 w-4 text-[#26096C]" />
                </div>
                <div className={`mt-2 text-2xl font-extrabold font-mono ${marginColor}`}>
                  {biaya.margin_persen}%
                </div>
                <div className="mt-1 text-xs text-slate-500">
                  HPP rata-rata:{" "}
                  <span className="font-mono font-semibold">
                    Rp{biaya.hpp_per_porsi_rata.toLocaleString("id-ID")}
                  </span>
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                <div className="flex items-center justify-between text-xs font-semibold text-[#475569]">
                  <span>Stok Bahan Kritis</span>
                  <Package className="h-4 w-4 text-[#F95B19]" />
                </div>
                <div className="mt-2 text-2xl font-extrabold font-mono text-[#F95B19]">
                  {stok.bahan_kritis.length} Item
                </div>
                <div className="mt-1 text-xs text-slate-500">
                  Estimasi belanja:{" "}
                  <span className="font-mono font-semibold">
                    Rp{stok.total_estimasi_belanja.toLocaleString("id-ID")}
                  </span>
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                <div className="flex items-center justify-between text-xs font-semibold text-[#475569]">
                  <span>Beban Dapur</span>
                  <CalendarClock className="h-4 w-4 text-[#26096C]" />
                </div>
                <div className="mt-2 text-2xl font-extrabold font-mono text-[#1E1B4B]">
                  {kapasitas.beban_dapur_persen}%
                </div>
                <div className="mt-1 text-xs text-slate-500">
                  {kapasitas.total_batch} batch ({kapasitas.total_menit_masak} menit)
                </div>
              </div>
            </div>

            {/* Quick Action Buttons */}
            <div className="grid gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setIntakeOpen(true)}
                className="flex items-center justify-between rounded-2xl bg-[#26096C] p-4 text-left text-white shadow-sm hover:bg-[#1A064D] transition-colors"
              >
                <div>
                  <div className="text-sm font-bold">
                    Input Pesanan dari Chat
                  </div>
                  <div className="mt-0.5 text-xs text-indigo-200">
                    Ekstrak chat WhatsApp otomatis &rarr; Gerbang 1 Verifikasi
                  </div>
                </div>
                <MessageSquarePlus className="h-6 w-6 text-[#F95B19] shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => setActiveTab("persetujuan")}
                className="flex items-center justify-between rounded-2xl border-2 border-[#F95B19] bg-[#FFF2EC] p-4 text-left text-[#1E1B4B] shadow-sm hover:bg-orange-100/70 transition-colors"
              >
                <div>
                  <div className="text-sm font-bold text-[#1E1B4B]">
                    Simulasi Perubahan Mendadak
                  </div>
                  <div className="mt-0.5 text-xs text-[#475569]">
                    Uji kenaikan harga bahan / tambahan porsi &rarr; 3 Opsi Penyelamatan
                  </div>
                </div>
                <Zap className="h-6 w-6 text-[#F95B19] shrink-0" />
              </button>
            </div>

            {/* Active Orders List */}
            <section className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
              <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
                <h2 className="text-base font-bold text-[#1E1B4B]">
                  Daftar Pesanan Aktif
                </h2>
                <span className="text-xs font-mono text-slate-500">
                  Target Margin: &ge;20%
                </span>
              </div>

              <div className="divide-y divide-slate-100">
                {biaya.rincian_per_pesanan.map((r) => {
                  const order = data.pesanan.find((p) => p.id === r.pesanan_id);
                  const statusColor =
                    order?.status === "terdampak"
                      ? "bg-[#FFF2EC] text-[#F95B19] border-orange-200"
                      : "bg-emerald-50 text-[#10B981] border-emerald-200";

                  return (
                    <div
                      key={r.pesanan_id}
                      className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between hover:bg-slate-50/70"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-sm text-[#1E1B4B]">
                            {r.nama_pelanggan}
                          </span>
                          <span
                            className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${statusColor}`}
                          >
                            {order?.status ?? "terkunci"}
                          </span>
                        </div>
                        <div className="text-xs text-[#475569]">
                          {r.menu_nama} •{" "}
                          <span className="font-mono font-semibold text-[#1E1B4B]">
                            {r.jumlah_porsi} porsi
                          </span>{" "}
                          @{" "}
                          <span className="font-mono">
                            Rp{r.harga_jual_per_porsi.toLocaleString("id-ID")}
                          </span>{" "}
                          • Kirim: {order?.tanggal_kirim}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-3">
                        <div className="text-right">
                          <div className="text-xs font-mono text-slate-500">
                            HPP Rp{r.hpp_per_porsi.toLocaleString("id-ID")}
                          </div>
                          <div
                            className={`text-sm font-extrabold font-mono ${
                              r.margin_persen >= 20
                                ? "text-[#10B981]"
                                : "text-[#EF4444]"
                            }`}
                          >
                            Margin {r.margin_persen}%
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleDownloadInvoice(r.pesanan_id)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-[#1E1B4B] hover:bg-slate-50"
                            title="Unduh Invoice DP (PDF)"
                          >
                            <FileDown className="h-3.5 w-3.5 text-[#26096C]" />
                            PDF
                          </button>
                          <button
                            type="button"
                            onClick={() => handleCopyWaOrder(r.pesanan_id)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-[#1E1B4B] hover:bg-slate-50"
                            title="Salin Draf WhatsApp"
                          >
                            {copiedOrderId === r.pesanan_id ? (
                              <Check className="h-3.5 w-3.5 text-[#10B981]" />
                            ) : (
                              <Copy className="h-3.5 w-3.5 text-[#26096C]" />
                            )}
                            WA
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        )}

        {activeTab === "persetujuan" && (
          <ShockRescueSection
            bahanList={data.bahan}
            pesananList={data.pesanan}
            onRefresh={fetchDashboard}
            onOpenTrace={() => setTraceOpen(true)}
          />
        )}

        {activeTab === "jadwal" && (
          <div className="grid gap-6 lg:grid-cols-2">
            {/* Jadwal Masak */}
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base font-bold text-[#1E1B4B]">
                    Jadwal Masak Terkini
                  </h2>
                  <p className="text-xs text-[#475569]">
                    Terupdate otomatis hanya setelah Gerbang 2 disetujui (
                    {approvedPlan ? `Versi ${approvedPlan.versi_draf}` : "Awal"})
                  </p>
                </div>
                <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-bold text-[#10B981]">
                  {kapasitas.total_batch} Batch
                </span>
              </div>

              <div className="space-y-2.5">
                {kapasitas.jadwal_batch.map((b) => (
                  <div
                    key={b.batch_ke}
                    className="flex items-center justify-between rounded-xl border border-slate-200 bg-[#F8FAFC] p-3"
                  >
                    <div className="flex items-center gap-3">
                      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#26096C] text-xs font-bold text-white font-mono">
                        #{b.batch_ke}
                      </span>
                      <div>
                        <div className="text-sm font-bold text-[#1E1B4B]">
                          {b.menu_nama}
                        </div>
                        <div className="text-xs text-slate-500">
                          {b.jumlah_porsi} porsi • {b.durasi_menit} menit
                        </div>
                      </div>
                    </div>
                    <div className="text-right font-mono text-xs font-bold text-[#26096C]">
                      {b.jam_mulai} - {b.jam_selesai}
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* Daftar Belanja */}
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base font-bold text-[#1E1B4B]">
                    Daftar Belanja Bahan
                  </h2>
                  <p className="text-xs text-[#475569]">
                    Stok bersih dihitung deterministik dari kebutuhan pesanan
                  </p>
                </div>
                <span className="font-mono text-sm font-bold text-[#F95B19]">
                  Rp{stok.total_estimasi_belanja.toLocaleString("id-ID")}
                </span>
              </div>

              <div className="space-y-2.5">
                {stok.items.map((item) => (
                  <div
                    key={item.bahan_id}
                    className={`flex items-center justify-between rounded-xl border p-3 ${
                      item.status_stok === "kritis"
                        ? "border-orange-200 bg-[#FFF2EC]"
                        : "border-slate-200 bg-[#F8FAFC]"
                    }`}
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-[#1E1B4B]">
                          {item.nama_bahan}
                        </span>
                        {item.status_stok === "kritis" && (
                          <span className="rounded-full bg-[#F95B19] px-2 py-0.5 text-[10px] font-bold text-white">
                            Perlu Beli
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-600 font-mono">
                        Butuh: {item.kebutuhan_total} {item.satuan} | Stok:{" "}
                        {item.stok_tersedia} {item.satuan}
                      </div>
                    </div>
                    <div className="text-right font-mono">
                      <div className="text-sm font-bold text-[#1E1B4B]">
                        {item.jumlah_beli > 0
                          ? `+${item.jumlah_beli} ${item.satuan}`
                          : "Aman"}
                      </div>
                      {item.estimasi_biaya > 0 && (
                        <div className="text-xs text-[#F95B19] font-semibold">
                          Rp{item.estimasi_biaya.toLocaleString("id-ID")}
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}

        {activeTab === "data" && (
          <div className="grid gap-6 lg:grid-cols-2">
            {/* CRUD Bahan */}
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
              <div>
                <h2 className="text-base font-bold text-[#1E1B4B]">
                  Manajemen Stok &amp; Harga Bahan
                </h2>
                <p className="text-xs text-[#475569]">
                  Mengubah harga atau stok bahan otomatis membatalkan draf
                  rencana lama (Gerbang 2).
                </p>
              </div>
              <div className="divide-y divide-slate-100">
                {data.bahan.map((b) => {
                  const isEditing = editingBahanId === b.id;
                  return (
                    <div
                      key={b.id}
                      className="flex flex-wrap items-center justify-between gap-2 py-3"
                    >
                      <div>
                        <div className="text-sm font-bold text-[#1E1B4B]">
                          {b.nama}
                        </div>
                        <div className="text-xs font-mono text-slate-500">
                          Rp{b.harga_satuan.toLocaleString("id-ID")} / {b.satuan}{" "}
                          • Stok: {b.stok_tersedia} {b.satuan}
                        </div>
                      </div>
                      {isEditing ? (
                        <div className="flex items-center gap-2">
                          <input
                            type="number"
                            value={editHarga}
                            onChange={(e) => setEditHarga(Number(e.target.value))}
                            className="w-24 rounded-lg border border-slate-300 px-2 py-1 text-xs font-mono"
                            aria-label="Harga satuan"
                          />
                          <input
                            type="number"
                            value={editStok}
                            onChange={(e) => setEditStok(Number(e.target.value))}
                            className="w-20 rounded-lg border border-slate-300 px-2 py-1 text-xs font-mono"
                            aria-label="Stok tersedia"
                          />
                          <button
                            type="button"
                            onClick={() => handleSaveBahan(b.id)}
                            className="rounded-lg bg-[#10B981] px-2.5 py-1 text-xs font-bold text-white"
                          >
                            Simpan
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingBahanId(b.id);
                            setEditHarga(b.harga_satuan);
                            setEditStok(b.stok_tersedia);
                          }}
                          className="rounded-lg border border-slate-300 px-3 py-1 text-xs font-semibold text-[#26096C] hover:bg-indigo-50"
                        >
                          Ubah
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Daftar Menu */}
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
              <div>
                <h2 className="text-base font-bold text-[#1E1B4B]">
                  Katalog Menu Katering (5 Menu)
                </h2>
                <p className="text-xs text-[#475569]">
                  Kapasitas batch &amp; waktu masak digunakan untuk perhitungan
                  beban dapur.
                </p>
              </div>
              <div className="divide-y divide-slate-100">
                {data.menu.map((m) => (
                  <div
                    key={m.id}
                    className="flex items-center justify-between py-3"
                  >
                    <div>
                      <div className="text-sm font-bold text-[#1E1B4B]">
                        {m.nama}
                      </div>
                      <div className="text-xs text-slate-500">
                        {m.waktu_masak_menit} menit / batch • Maks{" "}
                        {m.porsi_per_batch} porsi/batch
                      </div>
                    </div>
                    <div className="font-mono text-sm font-bold text-[#26096C]">
                      Rp{m.harga_default.toLocaleString("id-ID")}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}
      </main>

      {/* Modals & Drawers */}
      <AgentTracePanel
        open={traceOpen}
        onClose={() => setTraceOpen(false)}
        logs={data.agent_log}
      />

      <OrderIntakeModal
        open={intakeOpen}
        onClose={() => setIntakeOpen(false)}
        menuList={data.menu}
        onOrderConfirmed={fetchDashboard}
      />
    </div>
  );
}
