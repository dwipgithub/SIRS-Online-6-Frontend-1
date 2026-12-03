// Tab SATUSEHAT RL 3.7 Neonatal, Bayi, dan Balita. Dipanggil dari ../RL37.js
// (sudah dibungkus card). Memakai komponen generik Shared/SatuSehat/TabSatuSehatRL.js;
// backend GET/POST /apisirs6v2/rltigatitiktujuhsatusehat (+ /pratinjau).
// Kolom sama dengan tab SIRS RL 3.7 (14 kolom).
import React from "react";
import TabSatuSehatRL from "../../Shared/SatuSehat/TabSatuSehatRL";

const KONFIG_RL37 = {
  judul: "RL 3.7 Neonatal, Bayi, dan Balita",
  url: "/apisirs6v2/rltigatitiktujuhsatusehat",
  labelJenis: "Jenis Kegiatan",
  satuan: "kegiatan",
  kolom: [
    "rujukan_medis_rumah_sakit",
    "rujukan_medis_bidan",
    "rujukan_medis_puskesmas",
    "rujukan_medis_faskes_lainnya",
    "rujukan_medis_jumlah_hidup",
    "rujukan_medis_jumlah_mati",
    "rujukan_medis_total",
    "rujukan_non_medis_jumlah_hidup",
    "rujukan_non_medis_jumlah_mati",
    "rujukan_non_medis_total",
    "non_rujukan_jumlah_hidup",
    "non_rujukan_jumlah_mati",
    "non_rujukan_total",
    "dirujuk",
  ],
  kepala: [
    { label: "Rujukan Medis", colSpan: 7 },
    { label: "Rujukan Non Medis", colSpan: 3 },
    { label: "Non Rujukan", colSpan: 3 },
    { label: "Dirujuk" },
  ],
  subKepala: [
    "Rumah Sakit",
    "Bidan",
    "Puskesmas",
    "Faskes Lainnya",
    "Jumlah Hidup",
    "Jumlah Mati",
    "Total",
    "Jumlah Hidup",
    "Jumlah Mati",
    "Total",
    "Jumlah Hidup",
    "Jumlah Mati",
    "Total",
  ],
  lebarJenis: "24%",
  kunciBaris: (r) => r.nama_kegiatan,
  namaBaris: (r) => r.nama_kegiatan,
};

const TabSatuSehatRL37 = ({ user }) => (
  <TabSatuSehatRL konfig={KONFIG_RL37} user={user} />
);

export default TabSatuSehatRL37;
