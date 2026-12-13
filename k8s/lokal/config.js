// Alamat untuk: Kubernetes di laptop (Docker Desktop + Traefik)
// Setelah diubah, jalankan: kubectl apply -k k8s/lokal
// (tidak perlu build image baru; pod frontend otomatis di-restart).
window.SIRS_CONFIG = {
  // Backend (API). Akhiri dengan "/"
  URL_BACKEND: "http://localhost/",
  // Halaman login SSO Kemenkes
  URL_SSO: "http://akun-yankes.kemkes.go.id/",
  // Frontend ini (tujuan kembali setelah login SSO)
  URL_FRONTEND: "http://localhost/v3/",
};
