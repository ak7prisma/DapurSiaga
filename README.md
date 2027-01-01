# DapurSiaga — Agen Penyelamat Pesanan Katering

**DapurSiaga** adalah aplikasi web (PWA) berbasis Next.js App Router dan sistem agen AI *function calling* yang dirancang untuk lomba **Tech League 2026 (Software Development)**.

---

## 1. Ringkasan
DapurSiaga bukan sekadar chatbot. Aplikasi ini mengubah teks pesanan katering dari chat WhatsApp menjadi rencana biaya, jadwal masak per batch, daftar belanja bahan baku, dan dokumen Invoice DP (PDF), lalu secara otomatis mendeteksi dampak serta menyusun 3 opsi penyelamatan margin ketika terjadi perubahan mendadak (*shock*) seperti lonjakan harga bahan atau tambahan porsi mendadak. Seluruh angka HPP, margin, stok bersih, dan kapasitas dapur dihitung oleh kode deterministik yang dapat diaudit, bukan oleh LLM.

## 2. Masalah yang Diselesaikan
Pemilik usaha katering rumahan sering mengalami kerugian tersembunyi karena:
- Pesanan masuk lewat chat WhatsApp tidak terstruktur dan rentan salah hitung porsi/tanggal.
- Kenaikan harga bahan baku mendadak (misal ayam naik Rp3.000/porsi) menggerus margin keuntungan di bawah target tanpa disadari sebelum produksi dimulai.
- Tambahan porsi mendadak menyebabkan kekurangan stok bahan dan bentrok jadwal masak di dapur.
- Perubahan harga/menu pada pesanan yang sudah dikunci (*locked*) berisiko memicu komplain jika tidak melewati persetujuan pemilik dan pelanggan.

## 3. Arsitektur Sistem
DapurSiaga menerapkan siklus orkestrasi agen: **Rencana -> Eksekusi Alat -> Cek Ulang**, dengan pemisahan tegas antara ekstraksi bahasa alami (LLM) dan perhitungan angka (Deterministik):
- **Frontend (Mobile-First PWA)**: Next.js App Router, Tailwind CSS v4, Panel Jejak Agen real-time, Pusat Persetujuan, Jadwal & Belanja, serta CRUD Data Dasar.
- **Backend (Route Handlers)**: API Next.js yang divalidasi dengan `zod` dan melindungi mutasi database utama melalui validasi server pada 3 Gerbang Persetujuan.
- **Database**: PostgreSQL (Supabase) melalui `supabase/schema.sql` dan `supabase/seed.ts`, dilengkapi mode fallback lokal JSON/in-memory (`.data/dapursiaga-db.json`) agar aplikasi langsung berjalan tanpa konfigurasi env.

## 4. Daftar 9 Tool Wajib Agen
Setiap pemanggilan tool dicatat ke tabel `agent_log` dan ditampilkan secara real-time di **Panel Jejak Agen**:

| No | Nama Tool | Tipe | Fungsi |
| :--- | :--- | :--- | :--- |
| 1 | `baca_pesanan` | LLM Structured Output | Ekstrak nama pelanggan, menu, porsi, tanggal, dan harga dari chat bebas (dengan fallback parser deterministik). |
| 2 | `cek_stok` | DB Query | Menghitung stok bersih (`stok_tersedia` dikurangi kebutuhan pesanan aktif) dan estimasi biaya belanja. |
| 3 | `hitung_biaya` | Kode Deterministik | Menghitung HPP per porsi, total biaya, margin (%), dan kebutuhan bahan baku. |
| 4 | `cek_kapasitas` | Kode Deterministik | Menghitung beban dapur per jam/hari per batch dan mendeteksi bentrok jadwal. |
| 5 | `cari_terdampak` | DB Query | Mencari seluruh pesanan aktif yang terdampak kenaikan harga bahan atau perubahan porsi. |
| 6 | `simulasi_opsi` | Kode Deterministik | Menghasilkan 3 opsi penyelamatan terukur: (A) Naikkan harga jual, (B) Substitusi lauk, (C) Penyesuaian porsi/gramasi. |
| 7 | `susun_rencana` | Write Draft | Menyusun draf jadwal masak & daftar belanja tanpa mengunci database utama. |
| 8 | `terapkan_rencana` | Write DB (Protected) | Memperbarui pesanan, jadwal, dan daftar belanja; server menolak eksekusi jika persetujuan Gerbang 2/3 tidak valid. |
| 9 | `buat_dokumen` | File Generator | Membuat Invoice DP (PDF via `jspdf`) dan draf pesan teks WhatsApp untuk pelanggan. |

## 5. Tiga Gerbang Persetujuan (Human-in-the-Loop)
1. **Gerbang 1 (Konfirmasi Pesanan)**: Setelah `baca_pesanan`, pemilik memverifikasi dan dapat mengoreksi jumlah porsi, tanggal kirim, atau harga sebelum pesanan dikunci ke sistem.
2. **Gerbang 2 (Setujui Rencana — Aksi Kritis)**: Agen berhenti setelah menampilkan 3 kartu opsi penyelamatan. Persetujuan terikat pada `versi_draf`; jika data bahan atau pesanan berubah di tengah jalan, draf lama otomatis dibatalkan.
3. **Gerbang 3 (Persetujuan Pelanggan)**: Jika opsi mengubah harga atau menu pada pesanan berstatus `terkunci`, pemilik wajib menyalin draf WhatsApp dan mencentang konfirmasi *"Pelanggan Sudah Setuju"* sebelum server mengizinkan `terapkan_rencana`.

## 6. Tech Stack & Versi
- **Framework**: Next.js `16.5.3` (App Router), React `19.3.1`, TypeScript `^5`
- **Styling**: Tailwind CSS `4.3.3`
- **AI SDK**: `@google/genai` `^3.12.0` (Gemini Structured Output + Mode Fallback Manual)
- **Database**: `@supabase/supabase-js` `^2.121.0` (PostgreSQL + Local JSON fallback)
- **Validasi & Testing**: `zod` `^4.6.7`, `vitest`
- **Dokumen & Ikon**: `jspdf` `^4.2.1`, `lucide-react` `^1.98.0`

## 7. Cara Instalasi & Menjalankan
```bash
# 1. Install dependencies
npm install

# 2. (Opsional) Salin environment variables jika ingin menghubungkan Gemini & Supabase
cp .env.example .env.local

# 3. Jalankan development server
npm run dev
```
Buka `http://localhost:3000`. Aplikasi langsung siap dipakai dengan data sintetis awal meskipun `.env.local` belum diisi.

Untuk menyemai database Supabase secara manual:
1. Jalankan `supabase/schema.sql` di Supabase SQL Editor.
2. Jalankan `npx tsx supabase/seed.ts`.

## 8. Skenario Demo Wajib (Sabtu)
1. **Kondisi Awal**: 3 pesanan aktif Sabtu (`Pesanan A`: 150 porsi, `Pesanan B`: 60 porsi, `Pesanan C`: 40 porsi Nasi Kotak Ayam @ Rp25.000). HPP awal **Rp19.000/porsi**, Margin **24%** (Target minimal **20%**).
2. **Simulasi Shock**: Buka tab **Pusat Persetujuan** dan klik **"Jalankan Skenario Demo (Ayam Rp10rb + 50 Porsi)"**.
   - Harga ayam naik dari Rp7.000 ke Rp10.000 (HPP naik ke Rp22.000, Margin anjlok ke **12%**).
   - Pesanan B bertambah +50 porsi (total menjadi 300 porsi, stok ayam kritis `-120 porsi`).
3. **3 Opsi Penyelamatan (Pesanan A)**:
   - **Opsi A**: Naikkan harga ke Rp27.500 (Margin **20%**)
   - **Opsi B**: Ganti lauk Telur-Tempe (HPP Rp18.000, Margin **28%**)
   - **Opsi C**: Potongan ayam lebih kecil / gramasi hemat (HPP Rp20.000, Margin **20%**)
4. **Persetujuan & Audit**: Centang konfirmasi pelanggan (Gerbang 3), klik **Setujui & Terapkan Rencana**, lalu inspeksi langkah tool di **Panel Jejak Agen**, cek **Jadwal & Belanja**, dan unduh **Invoice DP (PDF)**. Gunakan tombol **Reset Demo** untuk mengulang kapan saja.

## 9. Testing & Verifikasi
```bash
# Menjalankan unit test fungsi deterministik & validasi gerbang persetujuan
npm test

# Memverifikasi build produksi Next.js
npm run build
```
