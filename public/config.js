// Konfigurasi alamat saat aplikasi DIBUKA (bukan saat build).
//
// File ini sengaja kosong. Saat "npm start" atau build biasa, alamat diambil
// dari file .env (REACT_APP_URL_*).
//
// Di Kubernetes, file ini DITIMPA oleh k8s/<lingkungan>/config.js, contoh:
//   window.SIRS_CONFIG = {
//     URL_BACKEND: "https://sirs6.kemkes.go.id/",
//     URL_FRONTEND: "https://sirs6.kemkes.go.id/v3/",
//     URL_SSO: "http://akun-yankes.kemkes.go.id/",
//   };
window.SIRS_CONFIG = {};
