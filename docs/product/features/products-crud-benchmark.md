# Spesifikasi CRUD Products dan Benchmark SQL Server

- **Status** — Draft untuk ditinjau sebelum implementasi.
- **Pemilik produk dan engineering** — Belum ditetapkan. Pemilik produk menyepakati cakupan dan cara membaca hasil. Pemilik engineering menjalankan verifikasi dan mencatat bukti.
- **Klasifikasi usulan** — Tier 3. Eksperimen lokal dengan pengguna tunggal dan data sintetis non-sensitif. [Tata kelola handbook](https://github.com/akbarfdlh2/engineering-handbook/blob/3f735942fa8851138e4aa2eada5aa61472d05753/00-governance/README.md)
- **Acuan** — Engineering Handbook dipin ke commit [`3f73594`](https://github.com/akbarfdlh2/engineering-handbook/commit/3f735942fa8851138e4aa2eada5aa61472d05753). Format mengikuti [spesifikasi fitur](https://github.com/akbarfdlh2/engineering-handbook/blob/3f735942fa8851138e4aa2eada5aa61472d05753/03-product/feature-spec-template.md).

## Tujuan dan cakupan

Pengembang dapat mencoba CRUD Products di `laravel-go` dan `laravel-rust`, lalu mengulang benchmark API pada 1.000.000 produk per aplikasi. Hasil membandingkan latensi, request berhasil per detik, dan pemakaian CPU serta RAM pada beban yang sama. Baseline performa akan berasal dari pengukuran pertama yang valid.

Cakupan mencakup API, halaman CRUD, SQL Server Docker, skrip seed dan restore, serta pengujian fungsional dan performa lokal. Di luar cakupan ada deployment publik, data pelanggan, integrasi produksi, dan perubahan pada fitur starter di luar Products.

## Kontrak CRUD

| ID | Endpoint | Perilaku yang dapat diverifikasi |
| --- | --- | --- |
| CRUD-01 | `POST /api/products` | Data valid menghasilkan `201` dan record tersimpan. SKU duplikat menghasilkan `409` tanpa menambah record. |
| CRUD-02 | `GET /api/products` | `200` dengan maksimal 50 produk, urutan `id` naik, filter kategori opsional, dan cursor `after_id`. Filter tanpa hasil mengembalikan daftar kosong. Cursor atau limit tidak valid menghasilkan `422`. |
| CRUD-03 | `GET /api/products/{id}` | ID yang ada menghasilkan `200` dengan detail yang sesuai. ID yang tidak ada menghasilkan `404`. |
| CRUD-04 | `PATCH /api/products/{id}` | `200` dengan produk terbaru. Field yang dikirim diperbarui dan field lain dipertahankan. ID yang tidak ada menghasilkan `404`. SKU duplikat menghasilkan `409`. |
| CRUD-05 | `DELETE /api/products/{id}` | `204` setelah produk terhapus dan tidak bisa diambil lagi. ID yang tidak ada, termasuk pengulangan delete, menghasilkan `404`. |
| UI-01 | Halaman Products di kedua app | Pengguna dapat melihat daftar/detail, memilih kategori, menambah, mengedit, dan menghapus produk setelah konfirmasi. Form mempertahankan input saat gagal. Status loading, kosong, gagal, dan berhasil terlihat. |

Kedua API memakai kontrak JSON dan kode error yang sama. `sku`, `name`, `category`, `price`, dan `stock` wajib saat create. Harga disimpan sebagai desimal dan dikirim sebagai string agar presisi terjaga. Stok berupa bilangan bulat nonnegatif. Validasi nilai dan panjang dilakukan di server. `PATCH` kosong dan input yang gagal validasi menghasilkan `422`. Format error memuat kode, pesan, dan kesalahan per field bila ada. Create memakai SKU unik dan klien tidak mengulang write otomatis saat hasilnya belum diketahui. Jika server mengembalikan konflik SKU, form meminta pengguna memeriksa produk yang sudah ada atau mengganti SKU. [Standar API](https://github.com/akbarfdlh2/engineering-handbook/blob/3f735942fa8851138e4aa2eada5aa61472d05753/01-engineering/api-and-compatibility.md)

UI memakai komponen React/Inertia yang tersedia. Verifikasi alur utama di desktop dan mobile, termasuk keyboard, fokus setelah dialog, reflow, kontras, dan pesan kesalahan, dengan target WCAG 2.2 AA. [Prinsip design system](https://github.com/akbarfdlh2/engineering-handbook/blob/3f735942fa8851138e4aa2eada5aa61472d05753/05-design-system/design-principles.md)

## Arsitektur dan data

**Keputusan usulan.** Gunakan satu instance SQL Server 2022 Developer di Docker Compose dengan volume persisten serta dua database identik, `products_go` dan `products_rust`. Konfigurasi saat ini memakai PostgreSQL. Dokumentasi framework tidak mencantumkan driver SQL Server bawaan, jadi CRUD memakai driver langsung dengan T-SQL berparameter yang setara. Kandidatnya `go-mssqldb` untuk Go dan `Tiberius` untuk Rust. Validasi koneksi, transaksi, pemetaan tipe, dan pool sebelum mengunci versi di dependency manifest. Dua database di instance yang sama memudahkan isolasi data tulis dengan konfigurasi server yang sama. Desain ini mengukur aplikasi beserta driver dan jalur query yang dipakai. [Laravel Go](https://laravel.com/go/docs/database) · [Laravel Rust](https://laravel.com/rust/docs/main/database) · [ADR handbook](https://github.com/akbarfdlh2/engineering-handbook/blob/3f735942fa8851138e4aa2eada5aa61472d05753/04-architecture/adr-template.md)

| ID | Rencana dan kriteria penerimaan |
| --- | --- |
| DB-01 | Satu sumber migrasi SQL yang berversi membuat skema identik. Tabel `products` memakai primary key `id`, unique index `sku`, index `(category, id)`, serta kolom nama, kategori, harga, stok, dan timestamp UTC. Setelah dijalankan ulang, tool melaporkan migrasi sudah diterapkan. |
| DB-02 | SQL Server mengisi ID 1–1.000.000 lewat `INSERT … SELECT` dan `GENERATE_SERIES` dengan compatibility level `160`. Nilai produk diturunkan dari nomor urut. Pemeriksaan pasca-seed mencatat `COUNT_BIG(*)`, rentang ID, constraint, dan kesetaraan isi. Pengulangan seed tidak menggandakan data. Waktu seed dicatat terpisah. |
| DB-03 | Backup dibuat setelah baseline tervalidasi. Restore database target diuji dan menghasilkan kembali hitungan serta isi baseline yang sama sebelum proses benchmark tulis. Runbook mencatat cara memulihkan database target bila seed atau uji terhenti. |

[Standar migrasi](https://github.com/akbarfdlh2/engineering-handbook/blob/3f735942fa8851138e4aa2eada5aa61472d05753/01-engineering/data-and-schema-migrations.md) · [SQL Server Docker](https://learn.microsoft.com/sql/linux/quickstart-install-connect-docker) · [T-SQL `GENERATE_SERIES`](https://learn.microsoft.com/en-us/sql/t-sql/functions/generate-series-transact-sql)

**Batas akses.** Aplikasi dan port database yang dipublikasikan hanya bisa diakses lokal. Operator lokal dan k6 menjalankan operasi sesuai cakupan benchmark. Koneksi aplikasi memakai akun yang diberi hak CRUD hanya pada database masing-masing. Akun migrasi dan restore terpisah. Simpan kredensial di konfigurasi lokal yang di-ignore dan gunakan konfigurasi contoh tanpa nilai rahasia. Terapkan batas request, timeout, dan pool yang sama pada kedua aplikasi. Log terstruktur memakai request ID tanpa kredensial atau payload sensitif. Skrip seed dan restore memeriksa nama database serta lingkungan benchmark sebelum menulis. Uji penolakan konfigurasi di luar cakupan. [Secure development](https://github.com/akbarfdlh2/engineering-handbook/blob/3f735942fa8851138e4aa2eada5aa61472d05753/02-security/secure-development.md) · [Guardrails](https://github.com/akbarfdlh2/engineering-handbook/blob/3f735942fa8851138e4aa2eada5aa61472d05753/01-engineering/guardrails.md)

## Protokol benchmark

1. **PERF-01** — Gunakan satu skrip k6 dengan fixture, payload, pemeriksaan isi respons, dan distribusi ID yang sama. Uji detail acak, list, list terfilter, create, update, delete, dan kombinasi 80% baca dengan 20% tulis. Tetapkan 1, 10, dan 50 virtual users sebagai titik awal. Sediakan SKU dan ID target terpisah per pekerja untuk skenario yang seharusnya berhasil.
2. **PERF-02** — Jalankan satu build release pada satu waktu di mesin yang sama. Catat versi toolchain, driver, image SQL Server, CPU/RAM, batas container, pool, dan timeout. Gunakan warm-up serta durasi yang sama, ulangi minimal tiga kali, dan selang-seling urutan Go/Rust. Pulihkan baseline sebelum skenario yang menulis. Pastikan load generator masih memiliki kapasitas selama pengukuran.
3. **PERF-03** — Sajikan p50/p95/p99, request berhasil per detik, error rate, dan variasi antarrun untuk setiap skenario. Pakai p95 pada skenario dan beban yang sama sebagai ukuran utama. Baca throughput bersama error rate, dan beri hasil **belum konklusif** jika selisih berada dalam variasi run atau data pengukuran belum valid. Simpan konfigurasi dan hasil mentah yang bisa ditelusuri ke commit aplikasi.
4. **PERF-04** — Ambil sampel CPU dan RSS proses aplikasi setiap satu detik selama fase idle setelah startup dan selama fase pengukuran tiap skenario. Gunakan durasi idle yang sama, keluarkan warm-up dan setup dari jendela ukur, serta catat versi dan pengaturan alat ukur. Laporkan CPU rata-rata dan puncak sampel sebagai persen dari satu inti logis, RSS rata-rata dan puncak sampel dalam MiB, serta detik CPU aplikasi per 1.000 request berhasil. Simpan angka mentah per run dan tampilkan median antarrun untuk setiap metrik ringkasan. Catat CPU dan memori container SQL Server pada jendela yang sama secara terpisah. Laporkan data yang hilang sebagai belum terverifikasi.

## Tahapan, verifikasi, dan bukti

| Tahap | Hasil yang diperlukan untuk lanjut |
| --- | --- |
| Perencanaan | Pemilik dan reviewer tercatat, klasifikasi disepakati, kontrak CRUD serta protokol pengukuran ditinjau sebelum eksekusi. Catat keputusan driver, batas akses lokal, dan prosedur restore. |
| Database dan spike | Bukti `DB-01`–`DB-03`, hasil koneksi nyata kedua aplikasi, serta uji parameter, transaksi, dan akses akun CRUD. |
| Implementasi | Kontrak `CRUD-01`–`CRUD-05` lulus suite integrasi yang sama di kedua aplikasi. Sertakan input salah, duplikasi SKU, ID hilang, pagination, dan kegagalan database. `UI-01` lulus uji browser serta pemeriksaan aksesibilitas manual. |
| Review perubahan | Build dan tes per aplikasi, `go test ./...`, `go vet ./...`, `cargo test`, `cargo clippy --all-targets`, pemeriksaan format, serta typecheck, lint, dan build frontend. CI mencatat hasil build, lint, tes, pemeriksaan secret, dependency, dan analisis statis terhadap commit saat perubahan diajukan. Review dilakukan oleh reviewer selain pembuat perubahan. |
| Eksekusi dan laporan | `PERF-01`–`PERF-04` dapat dijalankan ulang dari runbook. Hasil mencantumkan apa yang dijalankan, apa yang belum terverifikasi, dan bukti yang dapat diperiksa reviewer. |

Rencana lokasi berkas implementasi mencakup `infra/` untuk Compose, `database/` untuk migrasi dan seed bersama, `tests/benchmark/` untuk k6, dan `docs/operations/runbooks/` untuk langkah start, seed, restore, serta benchmark. Kode dan tes aplikasi mengikuti struktur yang sudah ada. Saat implementasi dimulai, dokumentasi root mencatat cara menjalankan, pemeriksaan, owner, serta rujukan handbook yang dipin. [Struktur repository](https://github.com/akbarfdlh2/engineering-handbook/blob/3f735942fa8851138e4aa2eada5aa61472d05753/01-engineering/repository-structure.md)

Status bukti saat ini **belum terverifikasi** untuk koneksi SQL Server, migrasi, seed, CRUD, UI, dan benchmark. Checklist di atas menjadi bukti keluar tiap tahap sesuai `GOV-01`, `PROD-01/02`, `ARC-01`, `ENG-02/05/06/07`, `SEC-02/04`, `OPS-02`, dan `DES-01`. Catat ketidaksesuaian, pemilik, dan tindakan sebelum menandai tahap selesai. [Control register](https://github.com/akbarfdlh2/engineering-handbook/blob/3f735942fa8851138e4aa2eada5aa61472d05753/00-governance/control-register.md) · [SDLC](https://github.com/akbarfdlh2/engineering-handbook/blob/3f735942fa8851138e4aa2eada5aa61472d05753/01-engineering/sdlc.md) · [Quality gates](https://github.com/akbarfdlh2/engineering-handbook/blob/3f735942fa8851138e4aa2eada5aa61472d05753/01-engineering/testing-and-quality-gates.md)
