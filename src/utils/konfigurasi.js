// Satu-satunya tempat aplikasi membaca alamat backend, SSO, dan frontend.
//
// Urutan sumber:
//   1. window.SIRS_CONFIG dari /v3/config.js (diatur saat deploy, mis. oleh
//      Kubernetes dari k8s/<lingkungan>/config.js)
//   2. REACT_APP_URL_* dari file .env (saat "npm start" / build biasa)
const config = (typeof window !== "undefined" && window.SIRS_CONFIG) || {};

/** Alamat backend (API), mis. "https://sirs6.kemkes.go.id/" atau "/" */
export const URL_BACKEND =
  config.URL_BACKEND || process.env.REACT_APP_URL_BACKEND || "/";

/** Alamat halaman login SSO Kemenkes */
export const URL_SSO = config.URL_SSO || process.env.REACT_APP_URL_SSO || "";

/** Alamat frontend (tujuan kembali dari SSO); kosong = alamat browser */
export const URL_FRONTEND =
  config.URL_FRONTEND || process.env.REACT_APP_URL_FRONTEND || "";
