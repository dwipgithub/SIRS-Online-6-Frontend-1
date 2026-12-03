// Tab SATUSEHAT RL 3.6 Kebidanan. Dipanggil dari ../RL36.js (sudah dibungkus card).
// Memakai komponen generik Shared/SatuSehat/TabSatuSehatRL.js; backend
// GET/POST /apisirs6v2/rltigatitikenamsatusehat (+ /pratinjau).
// Baris dikelompokkan per jenis kegiatan (seperti tab SIRS). Kolom mengikuti
// data SATUSEHAT: hidup/mati hanya satu pasang per kegiatan (berbeda dengan
// tab SIRS yang memecah hidup/mati per kelompok rujukan).
import React from "react";
import TabSatuSehatRL from "../../Shared/SatuSehat/TabSatuSehatRL";

const KONFIG_RL36 = {
  judul: "RL 3.6 Kebidanan",
  url: "/apisirs6v2/rltigatitikenamsatusehat",
  labelJenis: "Jenis Kegiatan",
  satuan: "kegiatan",
  kolom: [
    "rujukan_rs",
    "rujukan_bidan",
    "rujukan_puskesmas",
    "rujukan_faskes_lain",
    "non_medis",
    "non_rujukan",
    "dirujuk",
    "hidup",
    "mati",
  ],
  kepala: [
    { label: "Rujukan Medis", colSpan: 4 },
    { label: "Rujukan Non Medis" },
    { label: "Non Rujukan" },
    { label: "Dirujuk" },
    { label: "Jumlah Hidup" },
    { label: "Jumlah Mati" },
  ],
  subKepala: ["Rumah Sakit", "Bidan", "Puskesmas", "Faskes Lainnya"],
  lebarJenis: "28%",
  kelompok: (r) => r.jenis_kegiatan,
  kunciBaris: (r) => `${r.jenis_kegiatan}|${r.nama_kegiatan}`,
  namaBaris: (r) => r.nama_kegiatan,
};

const TabSatuSehatRL36 = ({ user }) => (
  <TabSatuSehatRL konfig={KONFIG_RL36} user={user} />
);

export default TabSatuSehatRL36;
