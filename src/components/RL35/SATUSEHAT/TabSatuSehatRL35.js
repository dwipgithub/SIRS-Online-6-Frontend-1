// Tab SATUSEHAT RL 3.5 Kunjungan. Dipanggil dari ../RL35.js (sudah dibungkus card).
// Memakai komponen generik Shared/SatuSehat/TabSatuSehatRL.js; backend
// GET/POST /apisirs6v2/rltigatitiklimasatusehat (+ /pratinjau).
// Kolom sama dengan tab SIRS RL 3.5, ditambah rata-rata kunjungan per hari
// dari SATUSEHAT (tidak dijumlahkan di baris Total).
import React from "react";
import TabSatuSehatRL from "../../Shared/SatuSehat/TabSatuSehatRL";

const KONFIG_RL35 = {
  judul: "RL 3.5 Kunjungan",
  url: "/apisirs6v2/rltigatitiklimasatusehat",
  labelJenis: "Jenis Kegiatan",
  satuan: "jenis kegiatan",
  kolom: [
    "kunjungan_dalam_kab_kota_laki_laki",
    "kunjungan_dalam_kab_kota_perempuan",
    "kunjungan_luar_kab_kota_laki_laki",
    "kunjungan_luar_kab_kota_perempuan",
    "total_kunjungan",
    "rata_rata_kunjungan_perhari",
  ],
  kepala: [
    { label: "Kunjungan Pasien Dalam Kota", colSpan: 2 },
    { label: "Kunjungan Pasien Luar Kota", colSpan: 2 },
    { label: "Total Kunjungan" },
    { label: "Rata-rata Kunjungan per Hari" },
  ],
  subKepala: ["Laki-Laki", "Perempuan", "Laki-Laki", "Perempuan"],
  tanpaTotal: ["rata_rata_kunjungan_perhari"],
  lebarJenis: "30%",
  kunciBaris: (r) => r.jenis_kegiatan,
  namaBaris: (r) => r.jenis_kegiatan,
};

const TabSatuSehatRL35 = ({ user }) => (
  <TabSatuSehatRL konfig={KONFIG_RL35} user={user} />
);

export default TabSatuSehatRL35;
