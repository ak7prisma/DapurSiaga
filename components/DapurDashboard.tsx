"use client";

import dynamic from "next/dynamic";
import Image from "next/image";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  Check,
  ChefHat,
  ChevronRight,
  ClipboardList,
  Copy,
  Database,
  FileDown,
  LayoutDashboard,
  MessageSquarePlus,
  Package,
  RotateCcw,
  ShieldAlert,
  Sparkles,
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
import type {
  CekKapasitasResult,
  CekStokResult,
  HitungBiayaResult,
} from "@/lib/deterministic";
import { ShockRescueSection } from "./ShockRescueSection";

const AgentTracePanel = dynamic(
  () => import("./AgentTracePanel").then((m) => m.AgentTracePanel),
  { ssr: false }
);

const OrderIntakeModal = dynamic(
  () => import("./OrderIntakeModal").then((m) => m.OrderIntakeModal),
  { ssr: false }
);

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

const NAV_ITEMS: Array<{
  id: ActiveTab;
  label: string;
  shortLabel: string;
  icon: typeof LayoutDashboard;
}> = [
  { id: "dasbor", label: "Dasbor Dapur", shortLabel: "Dasbor", icon: LayoutDashboard },
  { id: "persetujuan", label: "Pusat Persetujuan", shortLabel: "Persetujuan", icon: ShieldAlert },
  { id: "jadwal", label: "Jadwal & Belanja", shortLabel: "Jadwal", icon: CalendarClock },
  { id: "data", label: "Data Dasar", shortLabel: "Data", icon: Database },
];

export function DapurDashboard() {
  const [data, setData] = useState<DashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [resetting, setResetting] = useState(false);
  const [activeTab, setActiveTab] = useState<ActiveTab>("dasbor");
  const [traceOpen, setTraceOpen] = useState(false);
  const [intakeOpen, setIntakeOpen] = useState(false);
  const [copiedOrderId, setCopiedOrderId] = useState<string | null>(null);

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

  const pesananById = useMemo(
    () => new Map((data?.pesanan ?? []).map((p) => [p.id, p])),
    [data?.pesanan]
  );

  if (loading || !data) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F8FAFC]">
        <div className="text-center space-y-3">
          <Image
            src="/logo.png"
            alt="DapurSiaga"
            width={180}
            height={48}
            className="mx-auto h-10 w-auto object-contain animate-pulse motion-reduce:animate-none"
            priority
          />
          <p className="text-sm font-medium text-[#475569]">
            Menyiapkan workspace DapurSiaga...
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
    <div className="min-h-screen bg-[#F8FAFC] text-[#475569]">
      {/* DESKTOP FIXED SIDEBAR (Sonar AppShell Pattern) */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-[#E2E8F0] bg-white md:flex">
        <div className="flex h-16 items-center border-b border-[#E2E8F0] px-5">
          <button
            type="button"
            onClick={() => setActiveTab("dasbor")}
            className="flex items-center focus:outline-none"
          >
            <Image
              src="/logo.png"
              alt="DapurSiaga"
              width={160}
              height={42}
              className="h-9 w-auto object-contain"
              priority
            />
          </button>
        </div>

        <nav aria-label="Menu Utama" className="flex-1 space-y-1 p-3">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            const showAlert = item.id === "persetujuan" && hasTerdampak;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex min-h-11 w-full items-center justify-between rounded-xl px-3.5 text-sm font-medium transition-colors ${
                  active
                    ? "bg-[#26096C] font-semibold text-white shadow-xs"
                    : "text-[#1E1B4B]/80 hover:bg-[#FFF2EC] hover:text-[#26096C]"
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon className="h-5 w-5 shrink-0" />
                  <span>{item.label}</span>
                </span>
                {showAlert && (
                  <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#F95B19] text-[11px] font-bold text-white">
                    !
                  </span>
                )}
              </button>
            );
          })}

          <div className="pt-4 mt-4 border-t border-[#E2E8F0] space-y-1">
            <button
              type="button"
              onClick={() => setIntakeOpen(true)}
              className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3.5 text-sm font-medium text-[#1E1B4B]/80 hover:bg-[#FFF2EC] hover:text-[#26096C] transition-colors"
            >
              <MessageSquarePlus className="h-5 w-5 shrink-0 text-[#F95B19]" />
              <span>Input Pesanan Chat</span>
            </button>
            <button
              type="button"
              onClick={() => setTraceOpen(true)}
              className="flex min-h-11 w-full items-center justify-between rounded-xl px-3.5 text-sm font-medium text-[#1E1B4B]/80 hover:bg-indigo-50 hover:text-[#26096C] transition-colors"
            >
              <span className="flex items-center gap-3">
                <Activity className="h-5 w-5 shrink-0 text-[#26096C]" />
                <span>Jejak Agen AI</span>
              </span>
              <span className="rounded-full bg-[#26096C]/10 px-2 py-0.5 font-mono text-xs font-bold text-[#26096C]">
                {data.agent_log.length}
              </span>
            </button>
          </div>
        </nav>

        {/* Sidebar Footer Status */}
        <div className="border-t border-[#E2E8F0] p-4 space-y-2.5">
          <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-3 space-y-1.5">
            <div className="flex items-center justify-between text-[11px] font-semibold">
              <span className="text-[#475569]">Database</span>
              <span
                className={
                  data.config.supabase_configured
                    ? "text-[#10B981]"
                    : "text-[#F59E0B]"
                }
              >
                {data.config.supabase_configured ? "Supabase Live" : "Local JSON"}
              </span>
            </div>
            <div className="flex items-center justify-between text-[11px] font-semibold">
              <span className="text-[#475569]">Parser Chat</span>
              <span className="text-[#26096C]">
                {data.config.gemini_configured ? "Gemini 2.5" : "Deterministik"}
              </span>
            </div>
          </div>

          <button
            type="button"
            disabled={resetting}
            onClick={handleResetDemo}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold text-[#1E1B4B] hover:bg-slate-50 disabled:opacity-50 transition-colors"
          >
            <RotateCcw className={`h-3.5 w-3.5 ${resetting ? "animate-spin" : ""}`} />
            Reset Data Demo
          </button>
        </div>
      </aside>

      {/* MAIN WORKSPACE COLUMN */}
      <div className="flex min-h-screen flex-col md:pl-64">
        {/* Top Bar */}
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-[#E2E8F0] bg-white/90 px-4 backdrop-blur-md sm:px-6">
          <div className="flex items-center gap-3">
            <div className="md:hidden">
              <Image
                src="/logo.png"
                alt="DapurSiaga"
                width={132}
                height={34}
                className="h-7 w-auto object-contain"
                priority
              />
            </div>
            <div className="hidden md:flex items-center gap-2 text-xs font-medium text-[#475569]">
              <span className="font-semibold text-[#1E1B4B]">
                {NAV_ITEMS.find((n) => n.id === activeTab)?.label}
              </span>
              <span className="text-slate-300" aria-hidden="true">/</span>
              <span>Operasional Katering Sabtu</span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setTraceOpen(true)}
              className="inline-flex min-h-11 items-center gap-2 rounded-full border border-[#E2E8F0] bg-white px-4 py-2 text-xs font-semibold text-[#1E1B4B] shadow-2xs hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#26096C] transition-colors"
            >
              <Activity className="h-3.5 w-3.5 text-[#F95B19]" aria-hidden="true" />
              <span>Jejak Agen</span>
              <span className="rounded-full bg-[#26096C] px-1.5 py-0.2 font-mono text-[10px] font-bold text-white">
                {data.agent_log.length}
              </span>
            </button>

            <button
              type="button"
              disabled={resetting}
              onClick={handleResetDemo}
              className="inline-flex md:hidden h-11 w-11 items-center justify-center rounded-full border border-[#E2E8F0] bg-white text-[#1E1B4B] hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#26096C]"
              title="Reset Data Demo"
            >
              <RotateCcw
                className={`h-4 w-4 ${resetting ? "animate-spin motion-reduce:animate-none" : ""}`}
                aria-hidden="true"
              />
              <span className="sr-only">Reset Data Demo</span>
            </button>
          </div>
        </header>

        {/* Page Content */}
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 pb-24 sm:px-6 sm:py-8 md:pb-10 space-y-8">
          {/* Alert Banner if Margin Below Target */}
          {!biaya.memenuhi_target && activeTab !== "persetujuan" && (
            <div className="flex flex-col gap-3 rounded-2xl border border-[#F95B19]/40 bg-[#FFF2EC] p-4 sm:flex-row sm:items-center sm:justify-between shadow-card">
              <div className="flex items-start gap-3">
                <AlertTriangle className="h-5 w-5 shrink-0 text-[#F95B19] mt-0.5" />
                <div>
                  <h2 className="text-sm font-bold text-[#1E1B4B]">
                    Margin turun ke {biaya.margin_persen}% (di bawah target 20%)
                  </h2>
                  <p className="text-xs text-[#475569]">
                    Ada pesanan yang terdampak perubahan harga bahan atau porsi.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab("persetujuan")}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#F95B19] px-4 py-2 text-xs font-bold text-white hover:bg-orange-600 transition-colors"
              >
                Buka Pusat Persetujuan
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {activeTab === "dasbor" && (
            <div className="space-y-8">
              {/* Greeting / PageHeader (Sonar Style) */}
              <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <h1 className="text-2xl font-extrabold tracking-tight text-[#1E1B4B] sm:text-3xl">
                    Ringkasan Dapur Hari Sabtu
                  </h1>
                  <p className="mt-1 text-sm text-[#475569] sm:text-base">
                    {biaya.total_porsi} porsi aktif dipantau deterministik dengan
                    target margin minimal 20%.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setIntakeOpen(true)}
                  className="inline-flex min-h-10 w-fit items-center gap-2 rounded-full border border-[#E2E8F0] bg-white px-4 py-2 text-sm font-semibold text-[#1E1B4B] shadow-2xs hover:bg-[#FFF2EC] hover:border-[#F95B19]/40 transition-colors"
                >
                  <MessageSquarePlus className="h-4 w-4 text-[#F95B19]" />
                  <span>Input Pesanan Chat</span>
                </button>
              </div>

              {/* Spotlight Hero Card (Sonar Deep Indigo Card) */}
              <section className="overflow-hidden rounded-3xl bg-[#26096C] text-white shadow-card">
                <div className="grid items-stretch md:grid-cols-12">
                  <div className="flex flex-col justify-between gap-6 p-6 sm:p-8 md:col-span-7">
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                        <span className="inline-flex items-center rounded-full bg-[#F95B19] px-3 py-1 font-bold text-white">
                          {hasTerdampak ? "Butuh Penyelamatan" : "Operasional Siaga"}
                        </span>
                        <span className="inline-flex items-center rounded-full bg-white/15 px-3 py-1 text-indigo-100 font-mono">
                          Margin {biaya.margin_persen}%
                        </span>
                      </div>
                      <h2 className="text-xl font-extrabold tracking-tight text-white sm:text-2xl">
                        {hasTerdampak
                          ? "Deteksi Shock: Margin Tertekan di Bawah 20%"
                          : "Simulasi Perubahan Mendadak & Penyelamatan Margin"}
                      </h2>
                      <p className="text-sm leading-relaxed text-indigo-100/90">
                        {hasTerdampak
                          ? "Agen telah menandai pesanan terdampak dan menyiapkan 3 opsi penyelamatan terukur di Pusat Persetujuan."
                          : "Uji ketahanan profit dapur saat harga ayam melonjak dari Rp7.000 ke Rp10.000 dan pesanan bertambah +50 porsi."}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        onClick={() => setActiveTab("persetujuan")}
                        className="inline-flex items-center gap-2 rounded-full bg-[#F95B19] px-5 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-orange-600 transition-colors"
                      >
                        <Zap className="h-4 w-4" />
                        {hasTerdampak
                          ? "Pilih Opsi Penyelamatan"
                          : "Simulasi Perubahan Mendadak"}
                      </button>
                      <button
                        type="button"
                        onClick={() => setTraceOpen(true)}
                        className="inline-flex items-center gap-2 rounded-full bg-white/10 px-4 py-2.5 text-sm font-semibold text-white hover:bg-white/20 transition-colors"
                      >
                        <Sparkles className="h-4 w-4 text-[#F95B19]" />
                        Lihat Jejak Agen
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-col justify-center gap-3 bg-[#1A064D] p-6 sm:p-8 md:col-span-5">
                    <div className="text-xs font-semibold uppercase tracking-wider text-indigo-200">
                      Metrik Deterministik Saat Ini
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div className="rounded-2xl bg-white/10 p-3.5">
                        <div className="text-[11px] text-indigo-200">HPP / Porsi</div>
                        <div className="mt-1 font-mono text-lg font-extrabold text-white tabular-nums">
                          Rp{biaya.hpp_per_porsi_rata.toLocaleString("id-ID")}
                        </div>
                      </div>
                      <div className="rounded-2xl bg-white/10 p-3.5">
                        <div className="text-[11px] text-indigo-200">Total Porsi</div>
                        <div className="mt-1 font-mono text-lg font-extrabold text-white tabular-nums">
                          {biaya.total_porsi} box
                        </div>
                      </div>
                      <div className="rounded-2xl bg-white/10 p-3.5">
                        <div className="text-[11px] text-indigo-200">Stok Kritis</div>
                        <div className="mt-1 font-mono text-lg font-extrabold text-[#F95B19] tabular-nums">
                          {stok.bahan_kritis.length} item
                        </div>
                      </div>
                      <div className="rounded-2xl bg-white/10 p-3.5">
                        <div className="text-[11px] text-indigo-200">Beban Dapur</div>
                        <div className="mt-1 font-mono text-lg font-extrabold text-white tabular-nums">
                          {kapasitas.beban_dapur_persen}%
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </section>

              {/* KPI Summary Strip */}
              <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-card">
                  <div className="flex items-center justify-between text-xs font-semibold text-[#475569]">
                    <span>Pesanan Aktif</span>
                    <ClipboardList className="h-4 w-4 text-[#26096C]" />
                  </div>
                  <div className="mt-2 font-mono text-2xl font-extrabold text-[#1E1B4B] tabular-nums">
                    {biaya.total_porsi}
                  </div>
                  <div className="mt-1 text-xs text-[#475569]">
                    {data.pesanan.length} pelanggan terjadwal
                  </div>
                </div>

                <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-card">
                  <div className="flex items-center justify-between text-xs font-semibold text-[#475569]">
                    <span>Margin Rata-Rata</span>
                    <TrendingUp className="h-4 w-4 text-[#26096C]" />
                  </div>
                  <div
                    className={`mt-2 font-mono text-2xl font-extrabold tabular-nums ${marginColor}`}
                  >
                    {biaya.margin_persen}%
                  </div>
                  <div className="mt-1 text-xs text-[#475569]">
                    Target minimal &ge;20%
                  </div>
                </div>

                <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-card">
                  <div className="flex items-center justify-between text-xs font-semibold text-[#475569]">
                    <span>Estimasi Belanja</span>
                    <Package className="h-4 w-4 text-[#F95B19]" />
                  </div>
                  <div className="mt-2 font-mono text-2xl font-extrabold text-[#1E1B4B] tabular-nums">
                    Rp{(stok.total_estimasi_belanja / 1000).toFixed(0)}rb
                  </div>
                  <div className="mt-1 text-xs text-[#F95B19] font-semibold">
                    {stok.bahan_kritis.length} bahan perlu dibeli
                  </div>
                </div>

                <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-card">
                  <div className="flex items-center justify-between text-xs font-semibold text-[#475569]">
                    <span>Batch Masak</span>
                    <ChefHat className="h-4 w-4 text-[#26096C]" />
                  </div>
                  <div className="mt-2 font-mono text-2xl font-extrabold text-[#1E1B4B] tabular-nums">
                    {kapasitas.total_batch} Batch
                  </div>
                  <div className="mt-1 text-xs text-[#475569]">
                    {kapasitas.total_menit_masak} menit total
                  </div>
                </div>
              </div>

              {/* Active Orders Grid (Sonar Course-Card Pattern) */}
              <section className="space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-lg font-bold tracking-tight text-[#1E1B4B] sm:text-xl">
                      Pesanan Aktif Sabtu
                    </h2>
                    <p className="text-xs text-[#475569] sm:text-sm">
                      Klik PDF untuk mengunduh Invoice DP atau WA untuk menyalin draf
                      pesan pelanggan.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab("jadwal")}
                    className="inline-flex min-h-9 items-center gap-1 text-xs font-semibold text-[#26096C] hover:underline focus-visible:outline-2 focus-visible:outline-[#26096C]"
                  >
                    <span>Lihat Jadwal</span>
                    <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>

                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {biaya.rincian_per_pesanan.map((r) => {
                    const order = pesananById.get(r.pesanan_id);
                    const isTerdampak = order?.status === "terdampak";
                    const statusLabel =
                      order?.status === "terdampak"
                        ? "Terdampak"
                        : order?.status === "terkunci"
                        ? "Terkunci"
                        : order?.status ?? "Terkunci";

                    return (
                      <div
                        key={r.pesanan_id}
                        className="flex flex-col justify-between rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-card transition-all hover:border-[#26096C]/40"
                      >
                        <div className="space-y-3">
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span
                              className={`inline-flex items-center rounded-md px-2.5 py-1 font-bold ${
                                isTerdampak
                                  ? "bg-[#FFF2EC] text-[#F95B19]"
                                  : "bg-emerald-50 text-[#10B981]"
                              }`}
                            >
                              {statusLabel}
                            </span>
                            <span className="rounded-full bg-[#F1F5F9] px-2.5 py-0.5 font-mono font-semibold text-[#1E1B4B] tabular-nums">
                              {r.jumlah_porsi} porsi
                            </span>
                          </div>

                          <div>
                            <h3 className="text-base font-bold leading-snug text-[#1E1B4B]">
                              {r.nama_pelanggan}
                            </h3>
                            <p className="mt-0.5 text-xs text-[#475569]">
                              {r.menu_nama} · @Rp
                              {r.harga_jual_per_porsi.toLocaleString("id-ID")}
                            </p>
                          </div>

                          <div className="flex items-center justify-between rounded-xl bg-[#F8FAFC] px-3 py-2 text-xs">
                            <span className="font-mono text-[#475569]">
                              HPP Rp{r.hpp_per_porsi.toLocaleString("id-ID")}
                            </span>
                            <span
                              className={`font-mono font-extrabold ${
                                r.margin_persen >= 20
                                  ? "text-[#10B981]"
                                  : "text-[#EF4444]"
                              }`}
                            >
                              Margin {r.margin_persen}%
                            </span>
                          </div>
                        </div>

                        <div className="mt-4 flex items-center justify-between border-t border-[#E2E8F0]/80 pt-3">
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleDownloadInvoice(r.pesanan_id)}
                              className="inline-flex items-center gap-1 rounded-full border border-[#E2E8F0] bg-white px-3 py-1 text-xs font-semibold text-[#1E1B4B] hover:bg-slate-50"
                            >
                              <FileDown className="h-3.5 w-3.5 text-[#26096C]" />
                              Invoice
                            </button>
                            <button
                              type="button"
                              onClick={() => handleCopyWaOrder(r.pesanan_id)}
                              className="inline-flex items-center gap-1 rounded-full border border-[#E2E8F0] bg-white px-3 py-1 text-xs font-semibold text-[#1E1B4B] hover:bg-slate-50"
                            >
                              {copiedOrderId === r.pesanan_id ? (
                                <Check className="h-3.5 w-3.5 text-[#10B981]" />
                              ) : (
                                <Copy className="h-3.5 w-3.5 text-[#26096C]" />
                              )}
                              WA
                            </button>
                          </div>
                          <ChevronRight className="h-4 w-4 text-slate-400" />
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
            <div className="space-y-6">
              <div>
                <h1 className="text-2xl font-extrabold tracking-tight text-[#1E1B4B]">
                  Jadwal Masak &amp; Daftar Belanja
                </h1>
                <p className="mt-1 text-sm text-[#475569]">
                  Diperbarui otomatis setelah rencana melewati Gerbang 2 (
                  {approvedPlan ? `Versi ${approvedPlan.versi_draf}` : "Awal"}).
                </p>
              </div>

              <div className="grid gap-6 lg:grid-cols-2">
                <section className="rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-card space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="text-lg font-bold text-[#1E1B4B]">
                      Jadwal Batch Masak
                    </h2>
                    <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-[#10B981]">
                      {kapasitas.total_batch} Batch
                    </span>
                  </div>
                  <div className="space-y-2.5">
                    {kapasitas.jadwal_batch.map((b) => (
                      <div
                        key={b.batch_ke}
                        className="flex items-center justify-between rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5"
                      >
                        <div className="flex items-center gap-3">
                          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#26096C] font-mono text-xs font-bold text-white">
                            #{b.batch_ke}
                          </span>
                          <div>
                            <div className="text-sm font-bold text-[#1E1B4B]">
                              {b.menu_nama}
                            </div>
                            <div className="text-xs text-[#475569]">
                              {b.jumlah_porsi} porsi · {b.durasi_menit} menit
                            </div>
                          </div>
                        </div>
                        <div className="font-mono text-xs font-bold text-[#26096C]">
                          {b.jam_mulai} - {b.jam_selesai}
                        </div>
                      </div>
                    ))}
                  </div>
                </section>

                <section className="rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-card space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="text-lg font-bold text-[#1E1B4B]">
                      Daftar Belanja Bahan
                    </h2>
                    <span className="font-mono text-sm font-bold text-[#F95B19]">
                      Rp{stok.total_estimasi_belanja.toLocaleString("id-ID")}
                    </span>
                  </div>
                  <div className="space-y-2.5">
                    {stok.items.map((item) => (
                      <div
                        key={item.bahan_id}
                        className={`flex items-center justify-between rounded-xl border p-3.5 ${
                          item.status_stok === "kritis"
                            ? "border-[#F95B19]/40 bg-[#FFF2EC]"
                            : "border-[#E2E8F0] bg-[#F8FAFC]"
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
                          <div className="font-mono text-xs text-[#475569]">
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
                            <div className="text-xs font-semibold text-[#F95B19]">
                              Rp{item.estimasi_biaya.toLocaleString("id-ID")}
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              </div>
            </div>
          )}

          {activeTab === "data" && (
            <div className="space-y-6">
              <div>
                <h1 className="text-2xl font-extrabold tracking-tight text-[#1E1B4B]">
                  Data Dasar Katering
                </h1>
                <p className="mt-1 text-sm text-[#475569]">
                  Kelola stok, harga bahan baku, dan katalog menu. Perubahan harga
                  otomatis membatalkan draf rencana lama.
                </p>
              </div>

              <div className="grid gap-6 lg:grid-cols-2">
                <section className="rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-card space-y-4">
                  <h2 className="text-lg font-bold text-[#1E1B4B]">
                    Stok &amp; Harga Bahan
                  </h2>
                  <div className="divide-y divide-[#E2E8F0]">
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
                            <div className="font-mono text-xs text-[#475569]">
                              Rp{b.harga_satuan.toLocaleString("id-ID")} / {b.satuan}{" "}
                              · Stok: {b.stok_tersedia} {b.satuan}
                            </div>
                          </div>
                          {isEditing ? (
                            <div className="flex items-center gap-2">
                              <input
                                type="number"
                                value={editHarga}
                                onChange={(e) => setEditHarga(Number(e.target.value))}
                                className="w-24 rounded-lg border border-slate-300 px-2.5 py-1 font-mono text-xs"
                                aria-label="Harga satuan"
                              />
                              <input
                                type="number"
                                value={editStok}
                                onChange={(e) => setEditStok(Number(e.target.value))}
                                className="w-20 rounded-lg border border-slate-300 px-2.5 py-1 font-mono text-xs"
                                aria-label="Stok tersedia"
                              />
                              <button
                                type="button"
                                onClick={() => handleSaveBahan(b.id)}
                                className="rounded-full bg-[#10B981] px-3 py-1 text-xs font-bold text-white"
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
                              className="rounded-full border border-[#E2E8F0] px-3.5 py-1 text-xs font-semibold text-[#26096C] hover:bg-indigo-50"
                            >
                              Ubah
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </section>

                <section className="rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-card space-y-4">
                  <h2 className="text-lg font-bold text-[#1E1B4B]">
                    Katalog Menu (5 Menu)
                  </h2>
                  <div className="divide-y divide-[#E2E8F0]">
                    {data.menu.map((m) => (
                      <div
                        key={m.id}
                        className="flex items-center justify-between py-3"
                      >
                        <div>
                          <div className="text-sm font-bold text-[#1E1B4B]">
                            {m.nama}
                          </div>
                          <div className="text-xs text-[#475569]">
                            {m.waktu_masak_menit} menit / batch · Maks{" "}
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
            </div>
          )}
        </main>
      </div>

      {/* MOBILE BOTTOM NAVIGATION (Sonar MobileBottomNav Pattern) */}
      <nav
        aria-label="Navigasi Mobile"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-[#E2E8F0] bg-white/95 backdrop-blur-md md:hidden"
      >
        <div className="grid grid-cols-4 gap-1 px-2 py-1.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`relative flex flex-col items-center justify-center gap-1 rounded-xl py-2 text-[11px] font-semibold transition-colors ${
                  active ? "text-[#26096C]" : "text-[#475569]"
                }`}
              >
                <Icon
                  className={`h-5 w-5 ${
                    active ? "text-[#F95B19]" : "text-[#475569]"
                  }`}
                />
                <span>{item.shortLabel}</span>
              </button>
            );
          })}
        </div>
      </nav>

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
