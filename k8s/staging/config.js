// Alamat untuk: server staging
// Setelah diubah, jalankan: kubectl apply -k k8s/staging
// (tidak perlu build image baru; pod frontend otomatis di-restart).
window.SIRS_CONFIG = {
  // Backend (API). Akhiri dengan "/"
  URL_BACKEND: "http://192.168.49.39/",
  // Halaman login SSO Kemenkes
  URL_SSO: "http://akun-yankes.kemkes.go.id/",
  // Frontend ini (tujuan kembali setelah login SSO)
  URL_FRONTEND: "http://192.168.49.39/v3/",
};
