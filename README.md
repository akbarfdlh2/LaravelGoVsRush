# Benchmark CRUD Laravel Go vs Laravel Rust

Eksperimen lokal untuk membandingkan performa API Products pada **1.000.000 produk sintetis per aplikasi**. Kedua aplikasi memakai kontrak CRUD, skema, indeks, dan beban uji yang sama. Seluruh data awal dibuat langsung di SQL Server.

**Status saat ini:** spesifikasi sudah tersedia. CRUD Products, setup SQL Server Docker, seed, dan benchmark masih dalam tahap perencanaan.

## Hasil Go vs Rust

**Belum diukur.** Ringkasan ini akan menampilkan hasil pada **50 virtual users (VU)**. Laporan lengkap akan memuat hasil pada 1, 10, dan 50 VU, termasuk latensi, throughput berhasil, error rate, CPU, RAM, dan variasi antarpengulangan.

| Skenario | Go p95 (ms) | Rust p95 (ms) | Go req/s berhasil | Rust req/s berhasil | Error Go / Rust | Kesimpulan |
| --- | ---: | ---: | ---: | ---: | --- | --- |
| Detail produk | — | — | — | — | — | Belum diuji |
| Daftar produk | — | — | — | — | — | Belum diuji |
| Daftar per kategori | — | — | — | — | — | Belum diuji |
| Tambah produk | — | — | — | — | — | Belum diuji |
| Edit produk | — | — | — | — | — | Belum diuji |
| Hapus produk | — | — | — | — | — | Belum diuji |
| Campuran 80% baca / 20% tulis | — | — | — | — | — | Belum diuji |

**Cara membaca.** Bandingkan p95 pada skenario dan beban yang sama, lalu cek throughput berhasil dan error rate. Jika selisihnya masih dalam variasi antarpengulangan, hasilnya belum konklusif. Laporan mencatat commit aplikasi, konfigurasi uji, versi driver, dan spesifikasi mesin agar angka bisa ditelusuri dan diuji ulang.

### Penggunaan CPU dan RAM

| Skenario | CPU Go rata-rata / puncak | CPU Rust rata-rata / puncak | RAM Go rata-rata / puncak (MiB) | RAM Rust rata-rata / puncak (MiB) |
| --- | ---: | ---: | ---: | ---: |
| Idle setelah startup | — | — | — | — |
| Detail produk | — | — | — | — |
| Daftar produk | — | — | — | — |
| Daftar per kategori | — | — | — | — |
| Tambah produk | — | — | — | — |
| Edit produk | — | — | — | — |
| Hapus produk | — | — | — | — |
| Campuran 80% baca / 20% tulis | — | — | — | — |

CPU diukur dalam persen, dengan **100% setara pemakaian penuh satu inti logis**. RAM diukur sebagai RSS proses aplikasi dalam MiB. Laporan juga mencatat **detik CPU per 1.000 request berhasil** untuk membandingkan efisiensi saat throughput berbeda, serta CPU dan memori container SQL Server untuk setiap run Go dan Rust.

## Arsitektur yang direncanakan

```mermaid
flowchart LR
    Browser[Browser untuk uji CRUD]
    K6[k6 untuk benchmark API]
    Go[Laravel Go]
    Rust[Laravel Rust]
    Seed[Skrip seed T-SQL]

    subgraph Docker[Docker · SQL Server 2022 Developer]
        DBGo[(products_go)]
        DBRust[(products_rust)]
    end

    Browser --> Go
    Browser --> Rust
    K6 --> Go
    K6 --> Rust
    Go --> DBGo
    Rust --> DBRust
    Seed -->|1.000.000 produk| DBGo
    Seed -->|1.000.000 produk| DBRust
```

Saat benchmark, k6 menguji **satu aplikasi pada satu waktu**. Masing-masing punya database sendiri dalam instance SQL Server yang sama. Baseline data dipulihkan sebelum skenario tulis. Angka yang dihasilkan mencakup aplikasi, driver SQL Server, dan eksekusi query.

## Alur menjalankan eksperimen

1. Jalankan SQL Server lewat Docker Compose. Terapkan skema yang sama pada kedua database.
2. Jalankan seed T-SQL, verifikasi setiap database berisi tepat 1.000.000 produk dengan isi identik, lalu buat dan uji pemulihan backup baseline.
3. Jalankan build release Go dan Rust. Verifikasi kontrak API serta alur daftar, detail, tambah, edit, dan hapus melalui browser di kedua aplikasi.
4. Jalankan skenario k6 pada 1, 10, dan 50 VU. Gunakan warm-up, durasi, dan konfigurasi koneksi yang sama. Ukur CPU dan RAM saat idle serta selama setiap skenario. Ulangi minimal tiga kali dengan urutan aplikasi bergantian.
5. Simpan konfigurasi dan hasil mentah. Isi tabel perbandingan setelah hasil tiap skenario diperiksa.

Perintah Docker, seed, restore, dan k6 akan ditambahkan ke runbook saat implementasi tersedia.

## Dokumentasi

| Dokumen | Isi |
| --- | --- |
| [Spesifikasi fitur dan benchmark](docs/product/features/products-crud-benchmark.md) | Kontrak CRUD, skema dan seed, kriteria penerimaan, protokol uji, dan referensi quality gates. |
| [Laravel Go](laravel-go/README.md) | Dokumentasi starter aplikasi Go. |
| [Laravel Rust](laravel-rust/README.md) | Dokumentasi starter aplikasi Rust. |

Pemilik produk dan engineering masih perlu ditetapkan. Struktur dokumentasi mengikuti Engineering Handbook pada commit `3f73594`. [Engineering Handbook](https://github.com/akbarfdlh2/engineering-handbook/commit/3f735942fa8851138e4aa2eada5aa61472d05753)
