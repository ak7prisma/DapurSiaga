import { jsPDF } from "jspdf";
import type { Menu, Pesanan, Rencana, RescueOption } from "./types";

export interface DokumenResult {
  whatsapp_draft: string;
  invoice_nomor: string;
  total_tagihan: number;
  dp_minimal: number;
  pdf_data_uri: string;
}

export function generateWhatsAppDraft(params: {
  pesanan: Pesanan;
  menuNama: string;
  opsi?: RescueOption;
  dpPersen?: number;
}): string {
  const { pesanan, menuNama, opsi, dpPersen = 50 } = params;
  const harga = opsi ? opsi.harga_jual_baru : pesanan.harga_jual_per_porsi;
  const menuFinal = opsi ? opsi.menu_nama_baru : menuNama;
  const total = harga * pesanan.jumlah_porsi;
  const dp = Math.round((total * dpPersen) / 100);

  if (opsi) {
    return [
      `Halo *${pesanan.nama_pelanggan}*,`,
      ``,
      `Kami dari *DapurSiaga Katering* ingin menginformasikan pembaruan terkait pesanan Anda untuk tanggal *${pesanan.tanggal_kirim}* (${pesanan.jumlah_porsi} porsi).`,
      ``,
      `Karena adanya penyesuaian harga bahan baku ayam di pasar, kami mengajukan opsi terbaik agar kualitas & ketepatan waktu tetap terjaga:`,
      `• *Opsi Dipilih:* ${opsi.judul}`,
      `• *Menu:* ${menuFinal}`,
      `• *Harga per Porsi:* Rp${harga.toLocaleString("id-ID")}`,
      `• *Total Pesanan (${pesanan.jumlah_porsi} porsi):* Rp${total.toLocaleString("id-ID")}`,
      ``,
      `Mohon konfirmasi persetujuan Anda dengan membalas pesan ini *"SETUJU"* agar jadwal masak dapat kami kunci.`,
      `Terima kasih atas kerja samanya! 🙏`,
    ].join("\n");
  }

  return [
    `Halo *${pesanan.nama_pelanggan}*,`,
    ``,
    `Terima kasih telah memesan di *DapurSiaga Katering*! Berikut ringkasan pesanan Anda:`,
    `• *Menu:* ${menuFinal}`,
    `• *Jumlah:* ${pesanan.jumlah_porsi} porsi`,
    `• *Tanggal Kirim:* ${pesanan.tanggal_kirim}`,
    `• *Harga Satuan:* Rp${harga.toLocaleString("id-ID")}`,
    `• *Total Tagihan:* Rp${total.toLocaleString("id-ID")}`,
    `• *DP (${dpPersen}%):* Rp${dp.toLocaleString("id-ID")}`,
    ``,
    `Mohon konfirmasi jika detail di atas sudah sesuai. Terima kasih! 🙏`,
  ].join("\n");
}

export function generateInvoiceDpPdf(params: {
  pesanan: Pesanan;
  menuList: Menu[];
  rencana?: Rencana;
  dpPersen?: number;
}): DokumenResult {
  const { pesanan, menuList, dpPersen = 50 } = params;
  const menu = menuList.find((m) => m.id === pesanan.menu_id);
  const menuNama = menu?.nama ?? pesanan.menu_id;
  const totalTagihan = pesanan.harga_jual_per_porsi * pesanan.jumlah_porsi;
  const dpMinimal = Math.round((totalTagihan * dpPersen) / 100);
  const invoiceNomor = `INV-DS-${pesanan.id.toUpperCase()}-${pesanan.tanggal_kirim.replaceAll("-", "")}`;

  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
  });

  // Header Indigo
  doc.setFillColor(38, 9, 108); // #26096C
  doc.rect(0, 0, 210, 36, "F");

  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(20);
  doc.text("DapurSiaga Katering", 16, 17);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.text("Invoice Down Payment (DP) Resmi", 16, 25);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.text(invoiceNomor, 194, 17, { align: "right" });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.text(`Tanggal Cetak: ${new Date().toLocaleDateString("id-ID")}`, 194, 25, {
    align: "right",
  });

  // Info Pelanggan
  doc.setTextColor(30, 27, 75);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.text("Ditagihkan Kepada:", 16, 50);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.text(`Pelanggan : ${pesanan.nama_pelanggan}`, 16, 57);
  doc.text(`Tanggal Kirim : ${pesanan.tanggal_kirim}`, 16, 63);
  doc.text(`Status Pesanan : ${pesanan.status.toUpperCase()}`, 16, 69);
  if (pesanan.catatan) {
    doc.text(`Catatan : ${pesanan.catatan}`, 16, 75);
  }

  // Tabel Rincian
  const startY = 88;
  doc.setFillColor(248, 250, 252);
  doc.rect(16, startY, 178, 10, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.text("Menu Katering", 20, startY + 7);
  doc.text("Porsi", 110, startY + 7, { align: "right" });
  doc.text("Harga/Porsi", 148, startY + 7, { align: "right" });
  doc.text("Subtotal", 190, startY + 7, { align: "right" });

  doc.setFont("helvetica", "normal");
  doc.text(menuNama, 20, startY + 18);
  doc.text(String(pesanan.jumlah_porsi), 110, startY + 18, { align: "right" });
  doc.text(`Rp${pesanan.harga_jual_per_porsi.toLocaleString("id-ID")}`, 148, startY + 18, {
    align: "right",
  });
  doc.text(`Rp${totalTagihan.toLocaleString("id-ID")}`, 190, startY + 18, {
    align: "right",
  });

  doc.setDrawColor(226, 232, 240);
  doc.line(16, startY + 24, 194, startY + 24);

  // Ringkasan Pembayaran
  doc.setFont("helvetica", "bold");
  doc.text("Total Tagihan:", 130, startY + 35);
  doc.text(`Rp${totalTagihan.toLocaleString("id-ID")}`, 190, startY + 35, {
    align: "right",
  });

  doc.setFillColor(255, 242, 236); // #FFF2EC
  doc.rect(115, startY + 42, 79, 14, "F");
  doc.setTextColor(249, 91, 25); // #F95B19
  doc.setFontSize(11);
  doc.text(`DP Minimal (${dpPersen}%):`, 120, startY + 51);
  doc.text(`Rp${dpMinimal.toLocaleString("id-ID")}`, 190, startY + 51, {
    align: "right",
  });

  doc.setTextColor(71, 85, 105);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.text(
    "Dokumen ini dibuat secara deterministik oleh DapurSiaga setelah melewati Gerbang Persetujuan.",
    16,
    275
  );

  const pdfDataUri = doc.output("datauristring");
  const whatsappDraft = generateWhatsAppDraft({
    pesanan,
    menuNama,
    dpPersen,
  });

  return {
    whatsapp_draft: whatsappDraft,
    invoice_nomor: invoiceNomor,
    total_tagihan: totalTagihan,
    dp_minimal: dpMinimal,
    pdf_data_uri: pdfDataUri,
  };
}
