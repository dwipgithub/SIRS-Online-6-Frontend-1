// Alamat untuk: server produksi
// Setelah diubah, jalankan: kubectl apply -k k8s/production
// (tidak perlu build image baru; pod frontend otomatis di-restart).
window.SIRS_CONFIG = {
  // Backend (API). Akhiri dengan "/"
  URL_BACKEND: "https://sirs6.kemkes.go.id/",
  // Halaman login SSO Kemenkes
  URL_SSO: "http://akun-yankes.kemkes.go.id/",
  // Frontend ini (tujuan kembali setelah login SSO)
  URL_FRONTEND: "https://sirs6.kemkes.go.id/v3/",
};
