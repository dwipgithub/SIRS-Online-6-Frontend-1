// Tab SATUSEHAT RL 3.3 Rawat Darurat. Dipanggil dari ../RL33.js (sudah dibungkus card).
// Memakai komponen generik Shared/SatuSehat/TabSatuSehatRL.js; backend
// GET/POST /apisirs6v2/rltigatitiktigasatusehat (+ /pratinjau).
// Kolom "kategori" dari SATUSEHAT tidak ditampilkan; baris TOTAL tidak dipakai.
import React from "react";
import TabSatuSehatRL from "../../Shared/SatuSehat/TabSatuSehatRL";

const KONFIG_RL33 = {
  judul: "RL 3.3 Rawat Darurat",
  url: "/apisirs6v2/rltigatitiktigasatusehat",
  kolom: [
    "total_pasien_rujukan",
    "total_pasien_non_rujukan",
    "tindak_lanjut_dirawat",
    "tindak_lanjut_dirujuk",
    "tindak_lanjut_pulang",
    "mati_di_igd_laki_laki",
    "mati_di_igd_perempuan",
    "doa_laki_laki",
    "doa_perempuan",
    "luka_luka_laki_laki",
    "luka_luka_perempuan",
    "false_emergency",
  ],
  // Judul kolom sama dengan tab SIRS RL 3.3
  kepala: [
    { label: "Total Pasien", colSpan: 2 },
    { label: "Tindak Lanjut Pelayanan", colSpan: 3 },
    { label: "Mati di IGD", colSpan: 2 },
    { label: "DOA", colSpan: 2 },
    { label: "Luka-luka", colSpan: 2 },
    { label: "False Emergency" },
  ],
  subKepala: [
    "Rujukan",
    "Non Rujukan",
    "Dirawat",
    "Dirujuk",
    "Pulang",
    "Laki-laki",
    "Perempuan",
    "Laki-laki",
    "Perempuan",
    "Laki-laki",
    "Perempuan",
  ],
  kunciBaris: (r) => `${r.kategori}|${r.jenis_pelayanan}`,
  namaBaris: (r) => r.jenis_pelayanan,
};

const TabSatuSehatRL33 = ({ user }) => (
  <TabSatuSehatRL konfig={KONFIG_RL33} user={user} />
);

export default TabSatuSehatRL33;
