import {
  toolBacaPesanan,
  toolBuatDokumen,
  toolCariTerdampak,
  toolCekKapasitas,
  toolCekStok,
  toolHitungBiaya,
  toolSimulasiOpsi,
  toolSusunRencana,
  toolTerapkanRencana,
  type ParsedOrder,
} from "./agent-tools";
import { generateWhatsAppDraft } from "./documents";
import { getDbState, saveDbState } from "./db";
import { DEMO_TANGGAL_SABTU } from "./seed-data";
import type {
  AgentLog,
  Approval,
  Pesanan,
  Rencana,
  RescueOption,
} from "./types";

function appendLogs(dbLogs: AgentLog[], newLogs: AgentLog[]) {
  dbLogs.push(...newLogs);
  if (dbLogs.length > 100) {
    dbLogs.splice(0, dbLogs.length - 100);
  }
}

export async function runOrderIntakeFlow(chatText: string) {
  const db = await getDbState();
  const sessionId = `intake-${Date.now()}`;
  const logs: AgentLog[] = [];
  let step = 1;

  // 1. baca_pesanan (LLM Structured Output / Fallback)
  const baca = await toolBacaPesanan(
    { db, sessionId, stepOrder: step++ },
    chatText
  );
  logs.push(baca.log);

  const parsed: ParsedOrder = baca.result;
  const previewOrder: Pesanan = {
    id: `pesanan-${Date.now().toString().slice(-5)}`,
    nama_pelanggan: parsed.nama_pelanggan,
    menu_id: parsed.menu_id,
    jumlah_porsi: parsed.jumlah_porsi ?? 50,
    tanggal_kirim: parsed.tanggal_kirim ?? DEMO_TANGGAL_SABTU,
    harga_jual_per_porsi: parsed.harga_jual_per_porsi ?? 25000,
    status: "menunggu_konfirmasi",
    catatan: parsed.catatan,
  };

  const simulatedPesanan = [...db.pesanan, previewOrder];

  // 2. hitung_biaya
  const biaya = toolHitungBiaya(
    { db, sessionId, stepOrder: step++ },
    simulatedPesanan
  );
  logs.push(biaya.log);

  // 3. cek_stok
  const stok = toolCekStok(
    { db, sessionId, stepOrder: step++ },
    simulatedPesanan
  );
  logs.push(stok.log);

  // 4. cek_kapasitas
  const kapasitas = toolCekKapasitas(
    { db, sessionId, stepOrder: step++ },
    previewOrder.tanggal_kirim,
    simulatedPesanan
  );
  logs.push(kapasitas.log);

  appendLogs(db.agent_log, logs);
  await saveDbState(db);

  return {
    session_id: sessionId,
    gerbang: 1,
    parsed_order: parsed,
    preview_order: previewOrder,
    dampak_biaya: biaya.result,
    dampak_stok: stok.result,
    dampak_kapasitas: kapasitas.result,
    logs,
  };
}

export async function confirmGate1Order(input: {
  nama_pelanggan: string;
  menu_id: string;
  jumlah_porsi: number;
  tanggal_kirim: string;
  harga_jual_per_porsi: number;
  catatan: string;
}) {
  const db = await getDbState();
  const sessionId = `gate1-${Date.now()}`;
  const logs: AgentLog[] = [];
  let step = 1;

  const newOrder: Pesanan = {
    id: `pesanan-${Date.now().toString().slice(-5)}`,
    nama_pelanggan: input.nama_pelanggan,
    menu_id: input.menu_id,
    jumlah_porsi: input.jumlah_porsi,
    tanggal_kirim: input.tanggal_kirim,
    harga_jual_per_porsi: input.harga_jual_per_porsi,
    status: "terkunci",
    catatan: input.catatan,
  };

  db.pesanan.push(newOrder);

  // Susun & terapkan rencana untuk pesanan baru (Gerbang 1 sudah disetujui pemilik)
  const susun = toolSusunRencana(
    { db, sessionId, stepOrder: step++ },
    { tanggal: input.tanggal_kirim }
  );
  logs.push(susun.log);

  const now = new Date().toISOString();
  const approvalG1: Approval = {
    id: `app-g1-${Date.now()}`,
    rencana_id: susun.result.id,
    versi_draf: susun.result.versi_draf,
    gerbang: 1,
    status: "disetujui",
    catatan_pemilik: `Pesanan ${newOrder.nama_pelanggan} (${newOrder.jumlah_porsi} porsi) dikonfirmasi pemilik.`,
    disetujui_pelanggan_at: now,
    created_at: now,
  };
  const approvalG2: Approval = {
    id: `app-g2-${Date.now()}`,
    rencana_id: susun.result.id,
    versi_draf: susun.result.versi_draf,
    gerbang: 2,
    status: "disetujui",
    catatan_pemilik: "Otomatis disetujui bersama konfirmasi pesanan baru (Gerbang 1).",
    disetujui_pelanggan_at: null,
    created_at: now,
  };
  db.approvals.push(approvalG1, approvalG2);

  const terapkan = toolTerapkanRencana(
    { db, sessionId, stepOrder: step++ },
    susun.result.id
  );
  logs.push(terapkan.log);

  const doc = toolBuatDokumen(
    { db, sessionId, stepOrder: step++ },
    { pesananId: newOrder.id, rencanaId: susun.result.id }
  );
  logs.push(doc.log);

  appendLogs(db.agent_log, logs);
  await saveDbState(db);

  return {
    pesanan: newOrder,
    rencana: terapkan.rencana ?? susun.result,
    dokumen: doc.result,
    logs,
  };
}

export async function runShockRescueFlow(params: {
  bahanId: string;
  hargaBaru: number;
  pesananIdTambah?: string;
  tambahanPorsi?: number;
  targetPesananId?: string;
}) {
  const db = await getDbState();
  const sessionId = `shock-${Date.now()}`;
  const logs: AgentLog[] = [];
  let step = 1;

  // Terapkan shock pada data bahan & pesanan
  const bahan = db.bahan.find((b) => b.id === params.bahanId);
  const hargaLama = bahan?.harga_satuan ?? 0;
  if (bahan) {
    bahan.harga_satuan = params.hargaBaru;
    bahan.updated_at = new Date().toISOString();
  }

  if (params.pesananIdTambah && params.tambahanPorsi && params.tambahanPorsi > 0) {
    const pTambah = db.pesanan.find((p) => p.id === params.pesananIdTambah);
    if (pTambah) {
      pTambah.jumlah_porsi += params.tambahanPorsi;
      pTambah.catatan = `${pTambah.catatan} (+${params.tambahanPorsi} porsi tambahan)`;
    }
  }

  // Batalkan draf rencana lama karena data berubah (aturan Gerbang 2)
  for (const r of db.rencana) {
    if (r.status === "draf") {
      r.status = "dibatalkan";
    }
  }

  // 1. cari_terdampak
  const cari = toolCariTerdampak(
    { db, sessionId, stepOrder: step++ },
    { bahanId: params.bahanId, tanggal: DEMO_TANGGAL_SABTU }
  );
  logs.push(cari.log);

  // Tandai pesanan terdampak
  for (const p of cari.result) {
    const found = db.pesanan.find((o) => o.id === p.id);
    if (found) found.status = "terdampak";
  }

  // 2. hitung_biaya (kondisi setelah shock, sebelum penyelamatan)
  const biayaSetelahShock = toolHitungBiaya({ db, sessionId, stepOrder: step++ });
  logs.push(biayaSetelahShock.log);

  // 3. cek_stok
  const stokSetelahShock = toolCekStok({ db, sessionId, stepOrder: step++ });
  logs.push(stokSetelahShock.log);

  // 4. cek_kapasitas
  const kapasitasSetelahShock = toolCekKapasitas(
    { db, sessionId, stepOrder: step++ },
    DEMO_TANGGAL_SABTU
  );
  logs.push(kapasitasSetelahShock.log);

  // 5. simulasi_opsi (default target: pesanan-a atau terdampak pertama)
  const targetOrder =
    db.pesanan.find((p) => p.id === (params.targetPesananId ?? "pesanan-a")) ??
    cari.result[0] ??
    db.pesanan[0];

  const sim = toolSimulasiOpsi(
    { db, sessionId, stepOrder: step++ },
    targetOrder
  );
  logs.push(sim.log);

  // 6. susun_rencana (menyusun draf awal dengan opsi rekomendasi pertama)
  const susun = toolSusunRencana(
    { db, sessionId, stepOrder: step++ },
    {
      tanggal: DEMO_TANGGAL_SABTU,
      opsiTerpilih: sim.result[0],
      pesananTargetId: targetOrder.id,
    }
  );
  logs.push(susun.log);

  appendLogs(db.agent_log, logs);
  await saveDbState(db);

  const menuTarget = db.menu.find((m) => m.id === targetOrder.menu_id);
  const whatsappDraftsByOpsi: Record<string, string> = {};
  for (const opsi of sim.result) {
    whatsappDraftsByOpsi[opsi.id] = generateWhatsAppDraft({
      pesanan: targetOrder,
      menuNama: menuTarget?.nama ?? targetOrder.menu_id,
      opsi,
    });
  }

  return {
    session_id: sessionId,
    gerbang: 2,
    shock_summary: {
      bahan_nama: bahan?.nama ?? params.bahanId,
      harga_lama: hargaLama,
      harga_baru: params.hargaBaru,
      tambahan_porsi: params.tambahanPorsi ?? 0,
    },
    pesanan_terdampak: cari.result,
    target_pesanan: targetOrder,
    kondisi_setelah_shock: {
      biaya: biayaSetelahShock.result,
      stok: stokSetelahShock.result,
      kapasitas: kapasitasSetelahShock.result,
    },
    opsi_penyelamatan: sim.result,
    whatsapp_drafts: whatsappDraftsByOpsi,
    rencana_draf: susun.result,
    logs,
  };
}

export async function processGate2And3Approval(params: {
  rencanaId: string;
  opsiTerpilih?: RescueOption;
  pesananTargetId?: string;
  keputusan: "disetujui" | "ditolak";
  catatanPemilik?: string;
  pelangganSudahSetuju?: boolean;
}) {
  const db = await getDbState();
  const sessionId = `approve-${Date.now()}`;
  const logs: AgentLog[] = [];
  let step = 1;

  let rencana = db.rencana.find((r) => r.id === params.rencanaId);
  if (!rencana) {
    throw new Error("Rencana draf tidak ditemukan.");
  }

  if (params.keputusan === "ditolak") {
    rencana.status = "dibatalkan";
    const appReject: Approval = {
      id: `app-reject-${Date.now()}`,
      rencana_id: rencana.id,
      versi_draf: rencana.versi_draf,
      gerbang: 2,
      status: "ditolak",
      catatan_pemilik: params.catatanPemilik ?? "Ditolak pemilik di Gerbang 2",
      disetujui_pelanggan_at: null,
      created_at: new Date().toISOString(),
    };
    db.approvals.push(appReject);
    await saveDbState(db);
    return { status: "ditolak", rencana, logs };
  }

  // Jika pemilik memilih opsi berbeda dari draf awal, susun draf baru sesuai opsi yang dipilih
  if (
    params.opsiTerpilih &&
    rencana.ringkasan_biaya_json.opsi_terpilih_id !== params.opsiTerpilih.id
  ) {
    const susun = toolSusunRencana(
      { db, sessionId, stepOrder: step++ },
      {
        tanggal: rencana.tanggal,
        opsiTerpilih: params.opsiTerpilih,
        pesananTargetId: params.pesananTargetId,
      }
    );
    logs.push(susun.log);
    rencana = susun.result;
  }

  const now = new Date().toISOString();

  // Catat Gerbang 2 (jika belum ada untuk versi_draf ini)
  const existingG2 = db.approvals.find(
    (a) =>
      a.rencana_id === rencana!.id &&
      a.versi_draf === rencana!.versi_draf &&
      a.gerbang === 2 &&
      a.status === "disetujui"
  );
  if (!existingG2) {
    db.approvals.push({
      id: `app-g2-${Date.now()}`,
      rencana_id: rencana.id,
      versi_draf: rencana.versi_draf,
      gerbang: 2,
      status: "disetujui",
      catatan_pemilik: params.catatanPemilik ?? "Disetujui pemilik di Gerbang 2",
      disetujui_pelanggan_at: null,
      created_at: now,
    });
  }

  // Catat Gerbang 3 jika pelangganSudahSetuju === true
  if (params.pelangganSudahSetuju) {
    const existingG3 = db.approvals.find(
      (a) =>
        a.rencana_id === rencana!.id &&
        a.versi_draf === rencana!.versi_draf &&
        a.gerbang === 3 &&
        a.status === "disetujui"
    );
    if (!existingG3) {
      db.approvals.push({
        id: `app-g3-${Date.now()}`,
        rencana_id: rencana.id,
        versi_draf: rencana.versi_draf,
        gerbang: 3,
        status: "disetujui",
        catatan_pemilik: "Pelanggan sudah menyetujui perubahan (Gerbang 3).",
        disetujui_pelanggan_at: now,
        created_at: now,
      });
    }
  }

  // Coba jalankan terapkan_rencana (dilindungi server gate validation)
  const terapkan = toolTerapkanRencana(
    { db, sessionId, stepOrder: step++ },
    rencana.id
  );
  logs.push(terapkan.log);

  if (!terapkan.success) {
    appendLogs(db.agent_log, logs);
    await saveDbState(db);
    return {
      status: "menunggu_gerbang_3",
      error: terapkan.error,
      rencana,
      logs,
    };
  }

  // Generate dokumen setelah rencana resmi diterapkan
  const targetId =
    params.pesananTargetId ??
    rencana.ringkasan_biaya_json.perubahan_pesanan?.[0]?.pesanan_id ??
    db.pesanan[0]?.id;

  const doc = targetId
    ? toolBuatDokumen(
        { db, sessionId, stepOrder: step++ },
        {
          pesananId: targetId,
          rencanaId: rencana.id,
          opsi: params.opsiTerpilih,
        }
      )
    : null;
  if (doc) logs.push(doc.log);

  appendLogs(db.agent_log, logs);
  await saveDbState(db);

  return {
    status: "disetujui",
    rencana: terapkan.rencana ?? rencana,
    dokumen: doc?.result ?? null,
    logs,
  };
}
