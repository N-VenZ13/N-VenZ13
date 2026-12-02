# Panduan Pasang Profil 8-bit (N-VenZ13)

## 1. Buat repo profil
1. Buka https://github.com/new
2. **Repository name: `N-VenZ13`**, harus sama persis dengan username. GitHub akan menampilkan pesan "special repository".
3. Pilih **Public**. Jangan centang "Add a README" (README sudah disiapkan).
4. Klik **Create repository**.

## 2. Upload semua file
Pakai salah satu cara:

**Lewat web:** di halaman repo baru, klik *uploading an existing file*. Seret **isi** folder ini (bukan foldernya). Pastikan folder `.github` ikut. Folder yang namanya diawali titik kadang tersembunyi, aktifkan "show hidden files" di File Explorer. Lalu klik **Commit changes**.

**Lewat terminal:**
```bash
cd N-VenZ13
git init -b main
git add .
git commit -m "feat: 8-bit profile"
git remote add origin https://github.com/N-VenZ13/N-VenZ13.git
git push -u origin main
```

## 3. Jalankan workflow
1. Buka tab **Actions** di repo. Kalau diminta, klik "I understand my workflows, go ahead and enable them".
2. Workflow **Build 8-bit Profile** otomatis berjalan setelah push. Kalau tidak, klik workflow tersebut lalu **Run workflow**.
3. Tunggu sekitar 1–2 menit sampai centang hijau. Workflow membuat branch `output` yang berisi semua gambar.
4. Buka https://github.com/N-VenZ13. Profil sudah tampil. Kalau gambar belum muncul, refresh setelah beberapa menit.

Kalau langkah "Publish" gagal dengan error permission:
Settings → Actions → General → Workflow permissions → pilih **Read and write permissions** → Save, lalu jalankan ulang.

## 4. Cara mengubah isi
Semua teks ada di **`profile.config.json`**. Edit langsung di GitHub (ikon pensil), lalu commit. Workflow akan build ulang semua gambar secara otomatis.

| Yang mau diubah | Key di config |
|---|---|
| Teks mengetik di header | `typing` |
| Teks berjalan "STATUS LOG" | `statusLog` |
| Isi dialog "NPC DIALOGUE" | `dialogue` |
| Tombol sosmed | `socials` (ingat, link di `README.md` juga diubah) |
| Ikon skill | `inventory`. Nama ikon mengikuti `assets/icons.json` |
| Proyek / kartu quest | `quests`. Kalau menambah kartu, tambahkan juga baris `<a><img quest-05.svg>` di README |
| Bahasa yang disembunyikan di SKILL MASTERY | `stats.excludeLanguages`, contoh `["Blade", "CSS"]` |

Statistik (level, streak, top languages) diperbarui otomatis setiap hari sekitar pukul 00:17 WIB.

## 5. Preview di komputer sendiri (opsional)
Butuh Node.js 18 atau lebih baru:
```bash
node scripts/build.mjs --mock
```
Hasilnya ada di folder `dist/`. Buka file `.svg`-nya di browser. Data statistiknya contoh, bukan data asli.
