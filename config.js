// ============================================================
//  KONFIGURASI DOMPETKU, isi bagian ini (lihat README.md)
// ============================================================
export const CFG = {
  // 1) Salin dari Firebase Console › Project settings › Your apps › SDK setup and configuration › Config
  firebase: {
     apiKey: "AIzaSyC5h5V_Hca9oI79LGQusee1WiQIdC8iAX4",
     authDomain: "money-tracker-bd8c7.firebaseapp.com",
     projectId: "money-tracker-bd8c7",
     storageBucket: "money-tracker-bd8c7.firebasestorage.app",
     messagingSenderId: "103922402863",
     appId: "1:103922402863:web:fa56afeee5af42b886a8da"
  },

  // 2) Email Google milik admin (kamu). Admin bisa menambah/menghapus anggota.
  //    HARUS sama dengan email di firestore.rules.
  adminEmail: "yonyonaaa357@gmail.com",

  // 3) Model Gemini untuk membaca rekening koran (lihat daftar model di README).
  geminiModel: "gemini-3.8-flash",

  // 4) Opsional tapi disarankan: site key reCAPTCHA Enterprise untuk App Check.
  //    Kosongkan ("") kalau belum dipasang.
  recaptchaSiteKey: ""
};
