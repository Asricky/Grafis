# DCM Workspace

![Halaman masuk DCM Workspace di dcmworkspace.pages.dev](docs/screenshots/masuk-desktop.webp)

Halo! Ini aplikasi buat minta desain ke tim **DCM (Digital Creative Multimedia) GenBI Telkom University**. Divisi lain cukup kirim brief dari sini, lalu ikuti prosesnya sampai kontennya tayang. Nggak perlu lagi tanya status lewat chat satu per satu.

Coba langsung di **[dcmworkspace.pages.dev](https://dcmworkspace.pages.dev)**. Aplikasinya enak dipakai di HP dan bisa dipasang seperti aplikasi biasa, tapi tetap rapi di laptop.

## Sekilas

![Lima layar DCM Workspace di HP](docs/screenshots/layar-hp.webp)

Dari kiri: halaman masuk di situs live, Beranda PJ, form Buat request, detail request yang menunggu review, dan kalender tayang. Empat layar terakhir memakai data contoh, karena data aslinya berisi nama anggota.

![Beranda admin DCM di laptop](docs/screenshots/beranda-admin-desktop.webp)

Beranda tim DCM di laptop: request aktif per tahap, pintasan, dan jadwal tayang 7 hari ke depan (data contoh).

## Yang bisa kamu lakukan

### Kalau kamu PJ divisi

- **Buat request dalam 4 langkah:** pilih format dari "Mau bikin apa?" di Beranda, isi detail dan tanggal tayang, tulis brief, lalu kirim.
- **Foto per slide:** upload sampai 3 foto di tiap slide, maksimal 15 MB per foto. Desainer DCM bisa membuka atau mengunduh file aslinya dari halaman request.
- **Pantau status:** lihat request kamu dan request divisimu, dari brief sampai tayang.
- **Setujui atau minta revisi:** cek hasil desain langsung dari HP.
- **Kalender tayang:** lihat jadwal semua divisi biar nggak bentrok.
- **Notifikasi:** lonceng di atas memberi tahu tiap ada kabar dari tim DCM. Kalau aplikasinya sudah dipasang di layar utama, aplikasi menawarkan notifikasi di HP: kabar saat brief diterima atau dikembalikan, saat hasil desain siap dicek, saat jadwal tayang berubah, dan saat ada komentar baru. Di bagian atas lonceng ada daftar **Perlu kamu tindak lanjuti**: hasil desain yang menunggu kamu cek dan brief yang perlu dilengkapi. Tiap pagi ada pengingat kalau hasil desain sudah menunggu sejak kemarin atau brief belum dilengkapi dua hari. Bisa dinyalakan atau dimatikan kapan saja di Akun.
- **Selalu versi terbaru:** begitu ada pembaruan, muncul ajakan untuk memuat ulang.
- **Cari cepat:** tombol kaca pembesar membuka pencarian untuk menu, format, dan request.
- **Tur singkat:** waktu pertama masuk, aplikasi mengajak kamu keliling enam langkah. Mau lihat lagi? Buka Akun, lalu Putar tur lagi.

PJ cuma membuat request dan memantau prosesnya. Desain dan produksi tetap dikerjakan tim DCM.

### Kalau kamu tim DCM (admin)

- Cek brief yang masuk, lalu terima, kembalikan, atau tolak.
- Atur tim tiap request: satu PIC konten, satu sosmed, dan desainer sebanyak yang dibutuhkan (tekan **Tambah desainer**). Desainer pertama jadi PJ Desain.
- Kirim hasil desain, tandai siap tayang, dan buka lagi request yang sudah selesai kalau perlu.
- Lihat antrean, jadwal tayang, dan statistik request.
- Atur pengguna (setujui akun baru, ubah peran, blokir, hapus akun), aturan, divisi, dan proker.
- Impor dari Content Matrix, atau nyalakan sinkron dua arah supaya aplikasi dan matrix selalu sama.
- Catat task proker DCM di **Kalender > Tracker Proker**: PIC, deadline, status, link bukti, ringkasan per proker dan per divisi, dan Referensi Drive tim. Request di antrean ikut muncul di sana sendiri (tanda "Antrean") dan mengikuti statusnya; task lain tetap bisa ditambah manual.
- Lihat di mana tiap desainer sedang bertugas di **Kalender > Tracker Designer**, termasuk request yang belum punya desainer. Tombol **Salin untuk Sheets** menyalin tabelnya untuk ditempel di sheet Tracker Designer.
- Dapat notifikasi di HP saat ada request baru dari divisi yang kamu pegang sebagai PIC, saat kamu ditugaskan, saat PJ minta revisi, saat jadwal tayang berubah, dan saat ada komentar. Akun baru yang menunggu persetujuan juga dikabarkan ke semua admin.
- Lonceng notifikasi menampilkan **Perlu kamu tindak lanjuti**: desain yang sedang kamu kerjakan, brief yang perlu dicek, konten yang perlu diunggah. PJ melihat desain yang menunggu dicek dan brief yang perlu dilengkapi.
- Pengingat tiap pagi (mulai jam 07.00 WIB): konten yang tayang hari ini atau besok untuk sosmed, semua desain yang sedang dikerjakan untuk desainer (yang tayang dua hari lagi atau sudah lewat paling atas), dan untuk PIC: brief yang belum dicek serta request yang belum punya desainer.

## Cara kerjanya

### Tracker Proker

Daftar task internal tim DCM per proker, pengganti workbook tracker proker. Buka **Kalender**, lalu pilih **Tracker Proker** di samping **Kalender Tayang** (atau `/calendar?view=proker`). Hanya admin DCM yang aktif yang melihat pilihan ini. PJ tetap melihat Kalender Tayang seperti biasa, dan API menolak semua rute tracker untuk mereka (403), juga untuk akun yang menunggu persetujuan atau diblokir.

- Status task: To Do, In Progress, Revisi, Done. Terlambat bukan status: task yang belum Done dan deadline-nya sudah lewat (WIB) ditandai terlambat.
- Saat task ditandai Done, tanggal selesai diisi hari ini kalau kosong. Saat task dibuka lagi, tanggal selesai dikosongkan; tanggal lamanya tetap ada di riwayat task.
- PIC 1 wajib, PIC 2 dan PIC 3 opsional, tidak boleh orang yang sama, dan harus admin DCM aktif.
- Ringkasan menghitung tiap task sekali: per proker, dan per divisi DCM milik PIC 1. PIC yang belum punya divisi masuk "Belum dipetakan". Divisi tiap admin diatur di **Kelola > Divisi tim DCM**.
- Task tidak dihapus, tapi diarsipkan dan bisa dipulihkan. Setiap perubahan tercatat di riwayat task.
- Daftar proker tracker terpisah dari proker request desain di Pengaturan. Tracker tidak pernah mengubah request, tidak ikut kalender tayang, dan tidak ikut sinkron Content Matrix.
- **Impor workbook** membaca file tracker `.xlsx` di browser, menampilkan hasil uji dulu (siap, bermasalah, dilewati), lalu menyimpan setelah dikonfirmasi. Baris contoh dari template selalu dilewati, dan baris yang sudah pernah diimpor tidak masuk dua kali.

### Akun dan peran

- **PJ** daftar dengan nama, divisi, dan kata sandi, atau masuk dengan Google lalu melengkapi nama, divisi, dan kata sandi. Akun baru menunggu persetujuan admin dulu. Selama menunggu, PJ hanya melihat layar tunggu. Aplikasinya terbuka sendiri begitu akunnya disetujui.
- Divisi dipilih sekali saja. Setelah itu hanya admin yang bisa memindahkan PJ ke divisi lain.
- **Admin** adalah tim DCM. E-mail yang tercantum di secret `ADMIN_EMAILS` otomatis jadi admin saat masuk dengan Google. Admin juga bisa menjadikan orang lain admin di halaman **Pengguna** dan memberinya kata sandi sementara.

### Alur request

Statusnya mengikuti sheet "Flow Request Content" di Content Matrix:

| Status | Tampil sebagai | Langkah berikutnya |
|---|---|---|
| `submitted` | Menunggu cek brief | Admin menerima brief, mengembalikannya, atau menolak request |
| `needs_brief` | Brief perlu dilengkapi | PJ memperbaiki brief lalu mengirim ulang |
| `in_progress` | Sedang didesain | Admin mengirim hasil desain |
| `in_review` | Menunggu review | PJ atau admin menyetujui, atau minta revisi |
| `ready` | Siap tayang | Admin menandai sudah tayang |
| `done` | Selesai | Admin bisa membukanya lagi |
| `rejected`, `cancelled` | Ditolak, Dibatalkan | Admin bisa membukanya lagi |

Request non-konten selesai begitu desainnya disetujui. Request "unggah saja" melewati tahap desain: begitu diterima, langsung siap tayang. Semua langkah tercatat di riwayat request.

### Aturan

Nilai awalnya diambil dari sheet "Rules Request Content". Admin bisa mengubahnya di **Pengaturan**. Tiap aturan punya tiga mode: mati, peringatan (PJ harus konfirmasi dulu sebelum mengirim), atau blokir (hanya admin yang bisa melewatinya).

| Aturan | Nilai awal |
|---|---|
| Jarak minimal ke tanggal tayang | 7 hari kerja, peringatan |
| Jumlah slide feed carousel | Maksimal 7, blokir |
| Revisi | 2 kali untuk desain dan 2 kali untuk copywriting, blokir |
| Batas terakhir revisi | 2 hari sebelum tayang, peringatan |
| Pemberitahuan live report | 7 hari sebelumnya, peringatan |
| Request per divisi per minggu | 4, peringatan |
| Eskalasi | Menandai request yang menunggu 2 hari atau lebih |

Admin juga mengatur hari libur, apakah Sabtu dihitung hari kerja, dan jam layanan.

### Sinkron dengan Content Matrix

Sinkron ini mati sampai admin menyalakannya di halaman **Impor**. Sebelum menyalakannya, tekan **Lihat pratinjau** untuk melihat apa saja yang akan berubah.

- Baris baru di matrix otomatis jadi request di aplikasi, dan request dari aplikasi ditambahkan ke matrix.
- Kalau satu kolom diubah di kedua sisi, isi matrix yang dipakai.
- Kalau baris dihapus dari matrix, request-nya ikut dibatalkan di aplikasi. Riwayatnya tetap ada, dan request aktif lagi kalau barisnya dikembalikan. Kalau lebih dari 5 baris hilang sekaligus, sinkron otomatis berhenti dan menunggu admin mengecek pratinjau.
- Kalau request dibatalkan di aplikasi, barisnya dikosongkan dari matrix. Yang dikosongkan hanya kolom blok periode request itu, jadi blok periode lain di baris yang sama tidak tersentuh. Format dan dropdown-nya tetap. Kalau admin membuka lagi request itu, barisnya ditambahkan lagi di akhir bloknya.
- Sinkron berjalan di latar setiap ada perubahan, dan paling sering sekali semenit saat aplikasi dibuka.
- **PJ Desain** berisi desainer pertama, **Tim Desain** berisi semua desainer. Nama di dropdown Tim Desain (misalnya nama panggilan) dicocokkan ke akun admin DCM: nama lengkap yang sama, atau bagian dari nama lengkap kalau hanya cocok ke satu akun. Nama yang tidak cocok ke akun mana pun tetap tersimpan sebagai nama saja. Tim Desain yang kosong tidak menghapus desainer di aplikasi, karena PJ Desain ikut dihitung sebagai anggota tim. Desainer yang namanya belum ada di dropdown PJ Desain tidak ditulis ke matrix, dan laporan sinkron menyebutkan siapa orangnya.
- Kolom nomor HP di matrix tidak pernah dibaca atau diisi. Isinya hanya ikut dikosongkan bersama barisnya saat request dibatalkan.

## Teknologi

- React 19, React Router 8, dan TanStack Query 5, dibangun dengan Vite 8 dan Tailwind CSS 4
- API: Hono 5 di Cloudflare Pages Functions (`functions/api/[[path]].ts` meneruskan semua panggilan `/api` ke `server/app.ts`)
- Data: Google Sheets API v4 lewat service account. Saat dijalankan lokal, data disimpan di KV Wrangler.
- Masuk: nama dan kata sandi (PBKDF2), atau Google Identity Services. Sesi disimpan di cookie HttpOnly yang ditandatangani.
- PWA: web manifest dan service worker yang dibuat saat build (`scripts/vite-sw.ts`)
- Animasi halaman masuk dan tur: proyek Remotion di `motion/`
- Tes: Vitest

## Jalankan di komputer sendiri

Kamu butuh Node.js 22.22 atau yang lebih baru.

```powershell
npm install
```

```powershell
npm run dev
```

Buka <http://localhost:5173>. Saat pertama jalan, aplikasi membuat `.dev.vars` berisi secret sesi acak dan menyalakan login lokal. Buka **Login lokal untuk pengujian**, lalu pilih **Masuk sebagai PJ contoh**, **Coba sebagai PJ baru**, atau isi e-mail dan pilih peran sendiri. Datanya tersimpan di `.wrangler/state` sampai folder itu kamu hapus.

`npm run dev` menjalankan Vite di port 5173 untuk aplikasi dan Wrangler di port 8788 untuk API. Vite meneruskan `/api` ke Wrangler.

Mau mencoba login Google dan spreadsheet sungguhan di komputer sendiri? Ikuti [bagian 2 panduan setup](docs/SETUP.md#part-2-try-it-locally-optional). Untuk memasang aplikasinya online, ikuti [docs/SETUP.md](docs/SETUP.md) dari awal.

## Perintah

| Perintah | Fungsinya |
|---|---|
| `npm run dev` | Menjalankan aplikasi dan API dengan penyimpanan lokal |
| `npm run build` | Membangun aplikasi ke folder `dist` |
| `npm run preview` | Membangun, lalu menyajikan `dist` dan API dengan Wrangler di port 8788 |
| `npm run typecheck` | Memeriksa tipe di aplikasi dan API |
| `npm test` | Menjalankan tes unit dan tes API |
| `npm run icons` | Membuat ulang ikon PWA dari `brand-src/eskalasi-logo.png` |
| `npm run deploy` | Membangun dan mengunggah ke proyek Pages `dcmworkspace` sebagai production |

## Mengirim perubahan

Buat branch, lalu buka pull request ke `main`. GitHub menjalankan cek tipe, tes, dan build. Setelah direview dan di-merge, pengelola memasang versi barunya di web, jadi kamu tidak perlu akses Cloudflare. Langkahnya ada di [bagian 5 panduan setup](docs/SETUP.md#part-5-changes-from-contributors).

## Struktur folder

```text
src/        Aplikasi React: halaman, komponen, hook, dan pembaca XLSX
server/     API: route (app.ts), sesi, klien Google, penyimpanan, sinkron Content Matrix
shared/     Kode yang dipakai dua sisi: tipe, alur kerja, aturan, tanggal, importer dan sinkron matrix
functions/  Pintu masuk Cloudflare Pages untuk /api
motion/     Proyek Remotion untuk animasi halaman masuk dan klip tur
public/     File statis: manifest, header keamanan, gambar brand, ikon, klip tur
scripts/    Runner dev, pembuat ikon, plugin service worker
tests/      Tes Vitest, hanya dengan data karangan
docs/       Panduan setup dan tangkapan layar
```

## Data

Spreadsheet database berisi satu tab untuk tiap tabel. Tab dan kolom header yang belum ada dibuat sendiri oleh aplikasi.

| Tab | Isinya |
|---|---|
| `users` | Akun, peran, peran tim, divisi, status akun |
| `credentials` | Hash kata sandi. Tidak pernah ikut terkirim bersama data akun. |
| `requests` | Brief, jadwal, status, tim (PIC, semua desainer, sosmed), jumlah revisi, hasil, dan barisnya di Content Matrix |
| `activity` | Semua langkah yang terjadi pada sebuah request |
| `departments` | Divisi dan nama lain yang dipakai untuknya |
| `programs` | Proker dan divisinya |
| `settings` | Aturan dan pengaturan organisasi, disimpan sebagai JSON |
| `push_devices` | Perangkat yang menyalakan notifikasi, satu baris per browser |
| `proker_tasks` | Task Tracker Proker: proker, PIC 1 sampai 3, tanggal, status, link bukti, keterangan, arsip |
| `proker_categories` | Daftar proker untuk tracker (terpisah dari `programs`) |
| `proker_members` | Divisi DCM tiap admin, untuk ringkasan per divisi |
| `proker_drive` | Referensi Drive: folder, kegunaan, link, pengelola |
| `proker_history` | Riwayat perubahan task tracker |

Tiap baris punya nomor `version`. Kalau dua orang menyimpan request yang sama, simpanan kedua ditolak dan diminta memuat ulang, jadi simpanan pertama tidak tertimpa.

Kode request berbentuk `DCM-2612-001`: tahun, bulan, lalu nomor urut yang mulai lagi tiap bulan.

Impor Content Matrix diproses di browser. Admin mengunggah file `.xlsx`, atau API mengambil spreadsheet lewat service account lalu meneruskan balasan Google apa adanya. Dengan begitu browser yang mengurai datanya, dan API tetap di bawah batas CPU paket gratis Cloudflare.
