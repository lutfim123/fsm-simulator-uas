# FSM Simulator (DFA & NFA) — React + Vite + TypeScript

Aplikasi web interaktif berbasis browser untuk mensimulasikan **Deterministic Finite Automaton (DFA)**, **Non-deterministic Finite Automaton (NFA)**, dan **ε-NFA** langkah demi langkah. Dibangun menggunakan **React 18, Vite 6, TypeScript, dan SVG** dalam Bahasa Indonesia untuk mata kuliah **Teori Bahasa dan Otomata**.

## Fitur Aplikasi

### Fitur Wajib
1. **Panel Input Definisi Mesin**: Input manual 5-tupel FSM melalui teks formal (`#states`, `#initial`, `#accepting`, `#alphabet`, `#transitions`) lengkap dengan validasi kesalahan berbahasa Indonesia.
2. **Visualisasi Diagram Grafis Interaktif**: Menampilkan lingkaran tunggal untuk state biasa, lingkaran ganda untuk state akhir (*accepting*), panah masuk untuk state awal (*initial*), serta panah transisi berlabel simbol input (*self-loop* & panah dua arah otomatis melengkung agar tidak bertumpuk).
3. **Simulator Pengujian String**: Input string uji, pita karakter (*input tape*), kontrol **Mulai / Reset**, **Mundur 1 Simbol**, **Maju 1 Simbol**, **Jalankan Semua**, sorotan visual pada state & panah aktif, serta status akhir **ACCEPTED** atau **REJECTED**.

### Fitur Kreatif Tambahan
1. **Sinkronisasi 2 Arah (Teks Formal ↔ Tabel Transisi)**: Pengeditan lewat teks formal maupun matriks Tabel Transisi (termasuk tambah/hapus state, simbol alfabet, dan kolom `ε`) tersinkronisasi langsung.
2. **Diagram Interaktif (Drag, Zoom & Pan, Auto-Layout)**: Node state dapat digeser bebas menggunakan mouse, kanvas mendukung *zoom* dan *pan*, disertai tombol **Pas Layar** dan **Auto-Layout**.
3. **Deteksi Otomatis Tipe Mesin**: Mengenali secara otomatis apakah mesin tergolong **DFA**, **NFA**, atau **ε-NFA** beserta penjelasan alasannya.
4. **Jejak Eksekusi (*Step Trace*) & Auto-Play**: Daftar riwayat perpindahan state yang dapat diklik untuk melompat ke langkah tertentu, serta tombol **Putar Otomatis / Jeda** dengan pengatur kecepatan.
5. **Uji Massal (*Batch Tester*) & Ekspor Diagram**: Menguji banyak string sekaligus dalam tabel hasil dan mengekspor diagram ke berkas **SVG** atau **PNG** (resolusi 2x).
6. **Desain Academic Swiss + Mode Terang / Gelap**: Tampilan modern responsif dengan toggle **Mode Gelap / Mode Terang** yang tersimpan otomatis di browser.

## Menjalankan Secara Lokal

```bash
npm install
npm run dev
```

Build produksi:
```bash
npm run build
npm run preview
```

## Deploy Online

Proyek ini sudah dilengkapi konfigurasi siap deploy untuk ketiga platform:
- **Vercel**: Import repositori GitHub → klik **Deploy** (`vercel.json` otomatis terbaca).
- **Netlify**: Import repositori GitHub → klik **Deploy** (`netlify.toml` otomatis terbaca).
- **GitHub Pages**: Push ke branch `main`, lalu di GitHub buka **Settings → Pages → Source: GitHub Actions** (`.github/workflows/deploy.yml` otomatis men-deploy halaman).
