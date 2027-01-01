-- DapurSiaga Seed Data SQL (Supabase / PostgreSQL)
-- Jalankan file ini di Supabase SQL Editor SETELAH menjalankan supabase/schema.sql

BEGIN;

-- Bersihkan data lama agar idempoten (urutan aman terhadap foreign key)
DELETE FROM agent_log;
DELETE FROM approvals;
DELETE FROM rencana;
DELETE FROM pesanan;
DELETE FROM resep;
DELETE FROM bahan;
DELETE FROM menu;

-- 1. Menu Katering (5 Menu Rumahan)
INSERT INTO menu (id, nama, harga_default, waktu_masak_menit, porsi_per_batch) VALUES
  ('menu-ayam', 'Nasi Kotak Ayam', 25000, 45, 50),
  ('menu-telur-tempe', 'Nasi Kotak Telur-Tempe', 25000, 35, 60),
  ('menu-ayam-hemat', 'Nasi Kotak Ayam (Potong Hemat)', 25000, 40, 55),
  ('menu-rendang', 'Nasi Kotak Rendang Sapi', 35000, 90, 40),
  ('menu-tumpeng', 'Tumpeng Mini Kuning', 32000, 60, 30);

-- 2. Bahan Baku (8 Bahan)
INSERT INTO bahan (id, nama, satuan, harga_satuan, stok_tersedia, updated_at) VALUES
  ('bahan-ayam', 'Ayam Potong', 'porsi', 7000, 180, NOW()),
  ('bahan-telur', 'Telur Balado', 'butir', 2500, 400, NOW()),
  ('bahan-tempe', 'Tempe Orek', 'porsi', 3500, 400, NOW()),
  ('bahan-sapi', 'Daging Sapi', 'porsi', 15000, 60, NOW()),
  ('bahan-beras', 'Beras Premium', 'kg', 15000, 50, NOW()),
  ('bahan-sayur', 'Sayur & Sambal', 'porsi', 4000, 320, NOW()),
  ('bahan-kemasan', 'Box & Alat Makan', 'pcs', 2500, 350, NOW()),
  ('bahan-bumbu', 'Bumbu & Minyak', 'porsi', 2500, 400, NOW());

-- 3. Resep per Porsi
INSERT INTO resep (id, menu_id, bahan_id, jumlah_per_porsi) VALUES
  -- Nasi Kotak Ayam (HPP awal: 7000 + 3000 + 4000 + 2500 + 2500 = Rp19.000)
  ('r-ayam-1', 'menu-ayam', 'bahan-ayam', 1),
  ('r-ayam-2', 'menu-ayam', 'bahan-beras', 0.2),
  ('r-ayam-3', 'menu-ayam', 'bahan-sayur', 1),
  ('r-ayam-4', 'menu-ayam', 'bahan-kemasan', 1),
  ('r-ayam-5', 'menu-ayam', 'bahan-bumbu', 1),

  -- Nasi Kotak Telur-Tempe (HPP: 2500 + 3500 + 3000 + 4000 + 2500 + 2500 = Rp18.000)
  ('r-tt-1', 'menu-telur-tempe', 'bahan-telur', 1),
  ('r-tt-2', 'menu-telur-tempe', 'bahan-tempe', 1),
  ('r-tt-3', 'menu-telur-tempe', 'bahan-beras', 0.2),
  ('r-tt-4', 'menu-telur-tempe', 'bahan-sayur', 1),
  ('r-tt-5', 'menu-telur-tempe', 'bahan-kemasan', 1),
  ('r-tt-6', 'menu-telur-tempe', 'bahan-bumbu', 1),

  -- Nasi Kotak Ayam (Potong Hemat) (Saat ayam Rp10.000: 0.8*10000 + 12000 = Rp20.000)
  ('r-ah-1', 'menu-ayam-hemat', 'bahan-ayam', 0.8),
  ('r-ah-2', 'menu-ayam-hemat', 'bahan-beras', 0.2),
  ('r-ah-3', 'menu-ayam-hemat', 'bahan-sayur', 1),
  ('r-ah-4', 'menu-ayam-hemat', 'bahan-kemasan', 1),
  ('r-ah-5', 'menu-ayam-hemat', 'bahan-bumbu', 1),

  -- Nasi Kotak Rendang Sapi (HPP: Rp27.000)
  ('r-rnd-1', 'menu-rendang', 'bahan-sapi', 1),
  ('r-rnd-2', 'menu-rendang', 'bahan-beras', 0.2),
  ('r-rnd-3', 'menu-rendang', 'bahan-sayur', 1),
  ('r-rnd-4', 'menu-rendang', 'bahan-kemasan', 1),
  ('r-rnd-5', 'menu-rendang', 'bahan-bumbu', 1),

  -- Tumpeng Mini Kuning
  ('r-tmp-1', 'menu-tumpeng', 'bahan-ayam', 0.7),
  ('r-tmp-2', 'menu-tumpeng', 'bahan-telur', 1),
  ('r-tmp-3', 'menu-tumpeng', 'bahan-beras', 0.25),
  ('r-tmp-4', 'menu-tumpeng', 'bahan-sayur', 1),
  ('r-tmp-5', 'menu-tumpeng', 'bahan-kemasan', 1),
  ('r-tmp-6', 'menu-tumpeng', 'bahan-bumbu', 1);

-- 4. Pesanan Aktif Sabtu (Total 250 Porsi, Margin awal 24%)
INSERT INTO pesanan (id, nama_pelanggan, menu_id, jumlah_porsi, tanggal_kirim, harga_jual_per_porsi, status, catatan) VALUES
  ('pesanan-a', 'PT Maju Bersama (Pesanan A)', 'menu-ayam', 150, '2026-08-15', 25000, 'terkunci', 'Kirim Sabtu pukul 11.00 WIB, DP sudah masuk'),
  ('pesanan-b', 'Klinik Sehat (Pesanan B)', 'menu-ayam', 60, '2026-08-15', 25000, 'terkunci', 'Kirim Sabtu pukul 12.00 WIB'),
  ('pesanan-c', 'Komunitas Lari (Pesanan C)', 'menu-ayam', 40, '2026-08-15', 25000, 'terkunci', 'Kirim Sabtu pukul 13.00 WIB');

-- 5. Rencana Awal Sabtu (Disetujui)
INSERT INTO rencana (id, versi_draf, tanggal, jadwal_masak_json, daftar_belanja_json, ringkasan_biaya_json, status) VALUES
  (
    'rencana-sabtu-awal',
    1,
    '2026-08-15',
    '[
      {"batch_ke":1,"menu_id":"menu-ayam","menu_nama":"Nasi Kotak Ayam","jumlah_porsi":50,"jam_mulai":"06:00","jam_selesai":"06:45","durasi_menit":45,"pesanan_ids":["pesanan-a"]},
      {"batch_ke":2,"menu_id":"menu-ayam","menu_nama":"Nasi Kotak Ayam","jumlah_porsi":50,"jam_mulai":"06:45","jam_selesai":"07:30","durasi_menit":45,"pesanan_ids":["pesanan-a"]},
      {"batch_ke":3,"menu_id":"menu-ayam","menu_nama":"Nasi Kotak Ayam","jumlah_porsi":50,"jam_mulai":"07:30","jam_selesai":"08:15","durasi_menit":45,"pesanan_ids":["pesanan-a"]},
      {"batch_ke":4,"menu_id":"menu-ayam","menu_nama":"Nasi Kotak Ayam","jumlah_porsi":50,"jam_mulai":"08:15","jam_selesai":"09:00","durasi_menit":45,"pesanan_ids":["pesanan-b"]},
      {"batch_ke":5,"menu_id":"menu-ayam","menu_nama":"Nasi Kotak Ayam","jumlah_porsi":50,"jam_mulai":"09:00","jam_selesai":"09:45","durasi_menit":45,"pesanan_ids":["pesanan-b","pesanan-c"]}
    ]'::jsonb,
    '[
      {"bahan_id":"bahan-ayam","nama_bahan":"Ayam Potong","satuan":"porsi","kebutuhan_total":250,"stok_tersedia":180,"jumlah_beli":70,"harga_satuan":7000,"estimasi_biaya":490000}
    ]'::jsonb,
    '{"total_porsi":250,"total_pendapatan":6250000,"total_hpp":4750000,"hpp_per_porsi_rata":19000,"margin_rupiah":1500000,"margin_persen":24,"target_margin_persen":20,"memenuhi_target":true}'::jsonb,
    'disetujui'
  );

-- 6. Record Approval Awal
INSERT INTO approvals (id, rencana_id, versi_draf, gerbang, status, catatan_pemilik, disetujui_pelanggan_at, created_at) VALUES
  ('approval-awal-1', 'rencana-sabtu-awal', 1, 2, 'disetujui', 'Rencana awal Sabtu disetujui (Margin 24%)', NOW(), NOW());

COMMIT;
