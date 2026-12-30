// Nilai REACT_APP_URL_* dimasukkan ke bundle ketika aplikasi di-build.

/** Alamat backend (API), mis. "https://sirs6.kemkes.go.id/" atau "/" */
export const URL_BACKEND = process.env.REACT_APP_URL_BACKEND || "/";

/** Alamat halaman login SSO Kemenkes */
export const URL_SSO = process.env.REACT_APP_URL_SSO || "";

/** Alamat frontend (tujuan kembali dari SSO); kosong = alamat browser */
export const URL_FRONTEND = process.env.REACT_APP_URL_FRONTEND || "";
