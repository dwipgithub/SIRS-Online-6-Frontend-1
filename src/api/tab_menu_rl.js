import axios from "axios";

// Konfigurasi tab per RL dari tabel tab_menu_rl.
// Bila baris RL tidak ada atau permintaan gagal, kedua tab dianggap ON
// (perilaku sama seperti sebelum konfigurasi ini ada).
const BAWAAN = { sirs_manual: true, satusehat: true };

export const getTabMenuRL = async (token, kodeRL) => {
  try {
    const res = await axios.get("/apisirs6v2/tab-menu-rl", {
      headers: { Authorization: `Bearer ${token}` },
      params: { kode: kodeRL },
    });
    const baris = res.data?.data?.[0];
    if (!baris) return BAWAAN;
    return {
      sirs_manual: Boolean(baris.sirs_manual),
      satusehat: Boolean(baris.satusehat),
    };
  } catch (error) {
    console.error("Error fetching tab_menu_rl:", error);
    return BAWAAN;
  }
};
