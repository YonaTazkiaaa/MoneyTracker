# Dompetku: dashboard keuangan untuk keluarga & teman

Aplikasi web pencatat keuangan dengan fitur:
- Login Google, dan **hanya email yang didaftarkan admin** yang bisa masuk
- Data **terpisah per orang** (tidak ada yang bisa melihat data orang lain)
- Saldo semua rekening & e-money, pemasukan, pengeluaran, tersimpan, rasio menabung
- Target mingguan/bulanan (grafik lingkaran), grafik garis per minggu, kategori
- Langganan bulanan (Claude, Spotify, kuota, dll.)
- **Impor rekening koran** PDF/CSV/Excel, dibaca oleh **Gemini** (termasuk PDF hasil scan)
- Unduh CSV, dan bisa dipakai di HP maupun laptop (tersinkron)

Semua berjalan di **paket gratis** Firebase (Spark). Tidak perlu kartu kredit.

---

## Yang perlu disiapkan (±20 menit)

### 1. Buat project Firebase
1. Buka https://console.firebase.google.com → **Create a project** (Buat project).
2. Beri nama, mis. `dompetku-keluarga`. Google Analytics boleh dimatikan.
3. **Jangan** hubungkan billing/kartu kredit, supaya tetap di paket gratis Spark.

### 2. Daftarkan aplikasi web & salin konfigurasi
1. Di halaman project, klik ikon **Web `</>`** → beri nama `Dompetku` → **Register app**.
   (Centang "Also set up Firebase Hosting" boleh, boleh juga tidak.)
2. Salin isi `firebaseConfig` yang muncul ke **`public/config.js`** bagian `firebase: {...}`.
   Nilai ini memang dipakai di browser, jadi **bukan rahasia**. Keamanannya diatur oleh aturan Firestore.

### 3. Aktifkan login Google
**Build › Authentication › Get started › Sign-in method › Google › Enable** → pilih email dukungan → Save.

### 4. Buat database Firestore
**Build › Firestore Database › Create database** → pilih lokasi **asia-southeast2 (Jakarta)** → mode **production**.
Lalu buka tab **Rules**, hapus isinya, tempel seluruh isi `firestore.rules` (setelah email admin diganti, langkah 6) → **Publish**.

### 5. Aktifkan Gemini (AI Logic)
**Build › AI Logic › Get started** → pilih **Gemini Developer API** (yang gratis, tanpa billing) → ikuti sampai selesai.
- Nama model diatur di `public/config.js` (`geminiModel`). Bawaannya `gemini-3.8-flash`. Jika suatu saat
  model itu tidak tersedia, buka https://firebase.google.com/docs/ai-logic/models dan ganti dengan model *Flash* stabil terbaru.
- Langganan Gemini Premium/Google AI di HP **terpisah** dari API ini. Tier gratis API sudah cukup untuk keluarga.

### 6. Isi email admin (2 tempat, harus sama persis, huruf kecil)
- `public/config.js` → `adminEmail: "emailkamu@gmail.com"`
- `firestore.rules` → baris `myEmail() == "emailkamu@gmail.com"`

Juga ganti `ISI_PROJECT_ID` di **`.firebaserc`** dengan Project ID-mu (terlihat di Project settings).

### 7. Online-kan lewat GitHub Pages (tanpa install apa pun)
1. Buat repo **Public** bernama `dompetku` di GitHub (GitHub Pages gratis hanya untuk repo public).
   Yang terlihat publik hanya kode & konfigurasi Firebase (memang bukan rahasia) serta email admin. **Data keuangan tidak pernah ada di repo.**
2. Upload semua isi folder ini, termasuk folder `.github`.
3. Repo › **Settings › Pages › Build and deployment › Source: GitHub Actions**.
4. Tab **Actions** › tunggu workflow *Terbitkan ke GitHub Pages* selesai (centang hijau).
5. Situsmu: `https://USERNAME.github.io/dompetku/`
6. Firebase Console › **Authentication › Settings › Authorized domains › Add domain** › `USERNAME.github.io`.

Alternatif repo private: pakai Firebase Hosting dari komputer
(`npm install -g firebase-tools`, `firebase login`, `firebase deploy --only hosting,firestore:rules`),
situs di `https://PROJECT_ID.web.app`.

### 8. Pasang App Check (disarankan, mencegah API Gemini dipakai orang lain)
1. **Build › App Check › Apps** → pilih aplikasi web → **reCAPTCHA Enterprise** → ikuti petunjuk untuk membuat *site key*.
2. Tempel site key ke `recaptchaSiteKey` di `public/config.js`, lalu deploy ulang.
3. Setelah aplikasi berjalan normal beberapa hari, di App Check aktifkan **Enforce** untuk *Firebase AI Logic* dan *Cloud Firestore*.

### 9. Undang keluarga & teman
Masuk sebagai admin → tombol **Anggota** di kanan atas → tambahkan email Google mereka.
Mereka cukup membuka alamat situsmu dan masuk dengan Google.
Mencabut akses: hapus email dari daftar (datanya tetap tersimpan).

---

## Memindahkan data dari versi Claude
1. Buka Dompetku versi Claude → bagian Transaksi → **Salin sebagai CSV**.
2. Di Dompetku Firebase → **Impor rekening koran** → buka "Atau tempel teks mutasi" → tempel → **Baca**.
3. Aplikasi mengenali file cadangan, membuat rekening dengan nama yang sama, lalu memulihkan semua transaksi.
   Setelah itu, isi lagi saldo awal tiap rekening, langganan, dan target.

## Privasi (sampaikan ke anggota)
- Setiap anggota hanya bisa melihat datanya sendiri; aturan Firestore memblokir akses ke data orang lain.
- **Pemilik project Firebase (admin) secara teknis bisa membuka semua data lewat Firebase Console.**
- Isi rekening koran yang diimpor dikirim ke Gemini (Google) untuk dibaca. Dengan **tier gratis** Gemini API,
  Google dapat memakai isi permintaan untuk meningkatkan produknya. Jika keberatan, impor lewat CSV/Excel
  (dibaca di browser tanpa AI), atau pindah ke tier berbayar Gemini API.
- Kata sandi PDF hanya dipakai di browser untuk membuka file, tidak dikirim atau disimpan.

## Batas paket gratis (perkiraan, cek halaman harga Firebase)
Cukup untuk < 50 orang dengan pemakaian wajar. Jika kuota Gemini habis, aplikasi menampilkan pesan
dan kamu bisa mencoba lagi nanti; pencatatan manual tetap berjalan.

## Struktur file
```
public/index.html   tampilan
public/app.js       logika aplikasi
public/config.js    konfigurasi (isi sendiri)
firestore.rules     aturan keamanan database
firebase.json       konfigurasi hosting
.github/workflows/pages.yml    terbit otomatis ke GitHub Pages
```
