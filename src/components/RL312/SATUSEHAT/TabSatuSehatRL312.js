// Tab SATUSEHAT RL 3.12 Pembedahan. Dipanggil dari ../RL312.js (sudah dibungkus card).
// Memakai komponen generik Shared/SatuSehat/TabSatuSehatRL.js; backend
// GET/POST /apisirs6v2/rltigatitikduabelassatusehat (+ /pratinjau).
// Nama spesialisasi tersimpan dari SATUSEHAT; baris TOTAL SATUSEHAT tidak dipakai.
import React from "react";
import TabSatuSehatRL from "../../Shared/SatuSehat/TabSatuSehatRL";

const KONFIG_RL312 = {
  judul: "RL 3.12 Pembedahan",
  url: "/apisirs6v2/rltigatitikduabelassatusehat",
  labelJenis: "Jenis Spesialisasi",
  satuan: "jenis spesialisasi",
  // Judul kolom sama dengan tab SIRS RL 3.12
  kolom: ["khusus", "besar", "sedang", "kecil", "total"],
  kepala: [
    { label: "Khusus" },
    { label: "Besar" },
    { label: "Sedang" },
    { label: "Kecil" },
    { label: "Total" },
  ],
  subKepala: [],
  lebarJenis: "35%",
  kunciBaris: (r) => String(r.spesialisasi_id),
  namaBaris: (r) => r.nama_spesialisasi,
};

const TabSatuSehatRL312 = ({ user }) => (
  <TabSatuSehatRL konfig={KONFIG_RL312} user={user} />
);

export default TabSatuSehatRL312;
