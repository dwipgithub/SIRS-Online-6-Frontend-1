import { URL_FRONTEND, URL_SSO } from "./konfigurasi";

// Alamat aplikasi untuk kembali dari SSO (?continued=...).
// Diambil dari URL_FRONTEND (lihat konfigurasi.js); bila kosong (mis. saat
// "npm start" yang dibuka lewat IP yang bisa berubah), pakai alamat yang
// sedang dibuka browser.
export const alamatAplikasi = () =>
  URL_FRONTEND || `${window.location.origin}${process.env.PUBLIC_URL || ""}/`;

export const alamatLoginSSO = () => `${URL_SSO}?continued=${alamatAplikasi()}`;
