# Benchmark CRUD Laravel Go vs Laravel Rust

Eksperimen lokal untuk membandingkan API Products pada **1.000.000 produk sintetis per aplikasi**. Laravel Go dan Laravel Rust menyediakan UI di `/products` dan API di `/api/products`. Kedua aplikasi memakai skema SQL Server dan skenario k6 yang sama.

## Hasil Go vs Rust

**Smoke test, 10 virtual users (VU).** Rust mencatat p95 lebih rendah pada enam dari tujuh skenario. Go unggul pada beban campuran dengan p95 **3,83 ms** dan **5.348,1 request berhasil/detik**, dibanding Rust dengan **11,35 ms** dan **3.226,2 request berhasil/detik**.

| Skenario | Go p95 (ms) | Rust p95 (ms) | Go req/s berhasil | Rust req/s berhasil | p95 lebih rendah |
| --- | ---: | ---: | ---: | ---: | --- |
| Detail produk | 3.36 | 2.82 | 6168.2 | 7066.4 | Rust |
| Daftar produk | 6.37 | 4.20 | 2773.4 | 4226.2 | Rust |
| Daftar per kategori | 9.10 | 6.15 | 1959.4 | 2839.2 | Rust |
| Tambah produk | 19.77 | 7.63 | 846.3 | 2553.5 | Rust |
| Edit produk | 24.77 | 22.78 | 692.6 | 710.8 | Rust |
| Hapus produk | 19.72 | 19.53 | 840.4 | 888.5 | Rust |
| Campuran 80% baca / 20% tulis | 3.83 | 11.35 | 5348.1 | 3226.2 | Go |

Smoke test mencakup 1 dan 10 VU, 2 detik warm-up, 3 detik pengukuran, dan satu repetisi per kombinasi. Semua 28 run mencatat nol request gagal. Mesin uji memakai Intel Core i7-1165G7, RAM 15,3 GiB, SQL Server 2022, dan pool 20 koneksi per aplikasi. Laporan lokal tersedia di `bench/results/smoke/report.md`. Waktu seed dari T-SQL tercatat **113,73 detik** untuk `bench_go` dan **132,25 detik** untuk `bench_rust`.

Matriks penuh 1/10/50 VU dengan tiga repetisi masih parsial. Angka pada tabel berasal dari sebelum optimasi jalur pagination di checkout ini. Perlu pengukuran ulang untuk menilai dampaknya.

### Penggunaan CPU dan RAM

| Metrik aplikasi | Go | Rust |
| --- | --- | --- |
| CPU rata-rata dan puncak (%) | Belum diukur | Belum diukur |
| Detik CPU per 1.000 request berhasil | Belum diukur | Belum diukur |
| RSS rata-rata dan puncak (MiB) | Belum diukur | Belum diukur |

Runner mengambil sampel proses aplikasi tiap detik selama pemanggilan k6 untuk pengukuran, termasuk overhead singkat startup dan shutdown container k6. CPU 100% setara satu inti logis. Laporan mengelompokkan angka menurut skenario, VU, dan aplikasi. Metrik idle serta CPU dan memori SQL Server belum dikumpulkan otomatis.

## Kelebihan dan kekurangan

| Stack | Kelebihan di proyek ini | Kekurangan di proyek ini |
| --- | --- | --- |
| **Laravel Go** | Pada smoke test 10 VU, beban campuran 80% baca dan 20% tulis mencatat p95 terendah dan throughput tertinggi. Integrasi `go-mssqldb` memakai `database/sql`, yang sudah menyediakan pooling dan API query standar Go. | p95 lebih tinggi di enam skenario individual pada 10 VU. Selisih terbesar terlihat pada tambah produk (**19,77 ms** di Go dan **7,63 ms** di Rust). |
| **Laravel Rust** | Pada smoke test 10 VU, p95 lebih rendah di enam skenario individual, termasuk daftar produk (**4,20 ms** di Rust dan **6,37 ms** di Go). | Pada beban campuran yang sama, p95 lebih tinggi dan throughput lebih rendah. Integrasi `Tiberius` memakai pool `bb8` dengan kode tambahan untuk mengelola siklus koneksi dan menandai koneksi yang rusak. |

Kedua implementasi menjalankan T-SQL lewat driver langsung. Tim perlu memelihara query, pemetaan tipe SQL Server, dan penerjemahan error database di masing-masing aplikasi. Kontrak API dan skrip k6 yang sama membantu mendeteksi perbedaan perilaku saat salah satu implementasi berubah.

Jika beban produksi menyerupai skenario campuran, Go menjadi kandidat awal dari data ini. Jika beban didominasi endpoint individual seperti daftar dan tambah produk, Rust layak diuji lebih lanjut. Keputusan akhir memerlukan pengulangan pada beban yang representatif serta hasil CPU dan RAM yang terukur.

## Arsitektur

```mermaid
flowchart LR
    Browser[Browser untuk uji CRUD]
    K6[k6 untuk benchmark API]
    Go[Laravel Go]
    Rust[Laravel Rust]
    Seed[Skrip seed T-SQL]

    subgraph Docker[Docker · SQL Server 2022 Developer]
        DBGo[(bench_go)]
        DBRust[(bench_rust)]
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

## Menjalankan secara lokal

Butuh Linux dengan CPU logis 0–7 untuk pembagian CPU bawaan runner, Docker dengan Compose, Node.js 22 dan npm, Go 1.27, serta Rust 1.99 atau lebih baru. k6 berjalan lewat Docker.

1. Buat `bench/.env` dengan `MSSQL_SA_PASSWORD` untuk eksperimen lokal. Salin `.env.example` di masing-masing aplikasi jika `.env` belum ada, lalu sesuaikan password pada `MSSQL_URL` dan URL-encode karakter khusus dalam password. Go memakai `bench_go` dan Rust memakai `bench_rust`. Biarkan `DATABASE_URL` menunjuk ke SQLite untuk kebutuhan framework.
2. Siapkan baseline pada database benchmark khusus. `all` membuat ulang tabel `products` pada kedua database, menjalankan seed dan verifikasi, lalu membuat backup. Jalankan `up` saja untuk menyalakan container yang datanya masih diperlukan.

   ```bash
   bash bench/scripts/db.sh all
   ```

3. Build aset dan aplikasi dari root repository.

   ```bash
   (cd laravel-go && npm ci && npm run build && go build -o bin/app .)
   (cd laravel-rust && npm ci && npm run build && cargo build --release --locked)
   ```

4. Untuk membuka UI, jalankan aplikasi di terminal terpisah. Buka `http://127.0.0.1:8091/products` untuk Go dan `http://127.0.0.1:8092/products` untuk Rust. Tambahkan `APP_URL` yang sesuai agar URL aplikasi dan server konsisten.

   Jika `APP_KEY` masih kosong, isi sekali dengan `(cd laravel-go && ./bin/app key:generate)` dan `(cd laravel-rust && ./target/release/laravel-rust-skeleton key:generate)`.

   ```bash
   (cd laravel-go && APP_URL=http://127.0.0.1:8091 SERVER_HOST=127.0.0.1 SERVER_PORT=8091 ./bin/app)
   (cd laravel-rust && APP_URL=http://127.0.0.1:8092 SERVER_HOST=127.0.0.1 SERVER_PORT=8092 ./target/release/laravel-rust-skeleton)
   ```

5. Hentikan UI sebelum benchmark agar aplikasi lain tidak menambah beban. Jalankan konfigurasi default dengan 15 detik warm-up dan 30 detik ukur per run.

   ```bash
   run_dir="bench/results/full-$(date +%Y%m%d-%H%M%S)"
   RESULTS_DIR="$run_dir" bash bench/scripts/run-bench.sh
   node bench/scripts/summarize.mjs "$run_dir"
   ```

Runner menyimpan JSON dan log di direktori run. Laporan ditulis ke `report.md` di direktori yang sama. Gunakan direktori baru saat membandingkan build atau konfigurasi yang berbeda. Untuk pemeriksaan cepat, tambahkan `VUS_LIST="1 10" REPS=1 WARMUP_SECS=2 MEASURE_SECS=3` pada perintah runner.

## Dokumentasi

| Dokumen | Isi |
| --- | --- |
| [Spesifikasi fitur dan benchmark](docs/product/features/products-crud-benchmark.md) | Kontrak CRUD, skema dan seed, kriteria penerimaan, protokol uji, dan referensi quality gates. |
| [Runner benchmark](bench/scripts/run-bench.sh) | Restore baseline, menjalankan k6, dan merekam CPU/RAM per proses. |
| [Laravel Go](laravel-go/README.md) | Dokumentasi starter aplikasi Go. |
| [Laravel Rust](laravel-rust/README.md) | Dokumentasi starter aplikasi Rust. |

Pemilik produk dan engineering masih perlu ditetapkan. Struktur dokumentasi mengikuti Engineering Handbook pada commit `3f73594`. [Engineering Handbook](https://github.com/akbarfdlh2/engineering-handbook/commit/3f735942fa8851138e4aa2eada5aa61472d05753)
