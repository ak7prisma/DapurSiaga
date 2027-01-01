"use client";

import { useEffect } from "react";
import { Activity, CheckCircle2, Clock, ShieldAlert, X, XCircle } from "lucide-react";
import type { AgentLog } from "@/lib/types";

interface AgentTracePanelProps {
  open: boolean;
  onClose: () => void;
  logs: AgentLog[];
}

export function AgentTracePanel({ open, onClose, logs }: AgentTracePanelProps) {
  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const sortedLogs = [...logs].reverse();

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="trace-panel-title"
    >
      <aside
        aria-label="Panel Jejak Agen"
        className="flex h-full w-full max-w-lg flex-col bg-white shadow-2xl border-l border-slate-200"
      >
        <div className="flex items-center justify-between bg-[#26096C] px-5 py-4 text-white">
          <div className="flex items-center gap-2.5">
            <Activity className="h-5 w-5 text-[#F95B19]" aria-hidden="true" />
            <div>
              <h2 id="trace-panel-title" className="text-base font-bold text-white">
                Panel Jejak Agen
              </h2>
              <p className="text-xs text-indigo-200">
                Audit real-time pemanggilan 9 tool deterministik &amp; AI
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-indigo-100 hover:bg-[#1A064D] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white transition-colors"
          >
            <X className="h-5 w-5" aria-hidden="true" />
            <span className="sr-only">Tutup Panel Jejak Agen</span>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#F8FAFC]">
          {sortedLogs.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center">
              <Activity className="mx-auto h-8 w-8 text-slate-400 mb-2" />
              <p className="text-sm font-semibold text-[#1E1B4B]">
                Belum ada aktivitas agen
              </p>
              <p className="mt-1 text-xs text-[#475569]">
                Jalankan &ldquo;Input Pesanan dari Chat&rdquo; atau &ldquo;Simulasi
                Perubahan Mendadak&rdquo; untuk melihat jejak tool langkah demi langkah.
              </p>
            </div>
          ) : (
            sortedLogs.map((log) => {
              const statusBadge =
                log.status === "success"
                  ? "bg-emerald-50 text-[#10B981] border-emerald-200"
                  : log.status === "blocked"
                  ? "bg-[#FFF2EC] text-[#F95B19] border-orange-200"
                  : "bg-red-50 text-[#EF4444] border-red-200";

              const StatusIcon =
                log.status === "success"
                  ? CheckCircle2
                  : log.status === "blocked"
                  ? ShieldAlert
                  : XCircle;

              return (
                <div
                  key={log.id}
                  className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#26096C] text-xs font-bold text-white font-mono">
                        {log.step_order}
                      </span>
                      <span className="font-mono text-sm font-bold text-[#1E1B4B]">
                        {log.tool_name}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="inline-flex items-center gap-1 text-[11px] font-mono text-slate-500">
                        <Clock className="h-3 w-3" />
                        {log.duration_ms}ms
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${statusBadge}`}
                      >
                        <StatusIcon className="h-3 w-3" />
                        {log.status}
                      </span>
                    </div>
                  </div>

                  <div className="mt-2.5 grid gap-2">
                    <div>
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                        Input JSON
                      </div>
                      <pre className="mt-0.5 overflow-x-auto rounded-lg bg-slate-900 p-2 text-[11px] leading-relaxed text-slate-100 font-mono">
                        {JSON.stringify(log.input_json, null, 2)}
                      </pre>
                    </div>
                    <div>
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                        Output JSON
                      </div>
                      <pre className="mt-0.5 overflow-x-auto rounded-lg bg-indigo-950 p-2 text-[11px] leading-relaxed text-indigo-100 font-mono">
                        {JSON.stringify(log.output_json, null, 2)}
                      </pre>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </aside>
    </div>
  );
}
