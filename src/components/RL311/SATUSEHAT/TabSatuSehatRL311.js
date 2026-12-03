// Tab SATUSEHAT RL 3.11 Gigi dan Mulut (laporan TAHUNAN). Dipanggil dari ../RL311.js.
// Memakai komponen generik Shared/SatuSehat/TabSatuSehatRL.js; backend
// GET/POST /apisirs6v2/rltigatitiksebelassatusehat (+ /pratinjau).
import React from "react";
import TabSatuSehatRL from "../../Shared/SatuSehat/TabSatuSehatRL";

const KONFIG_RL311 = {
  judul: "RL 3.11 Gigi dan Mulut",
  url: "/apisirs6v2/rltigatitiksebelassatusehat",
  tahunan: true,
  labelJenis: "Jenis Kegiatan",
  satuan: "jenis kegiatan",
  kolom: ["jumlah"],
  kepala: [{ label: "Jumlah" }],
  subKepala: [],
  lebarJenis: "75%",
  lebarKolom: "180px",
  kunciBaris: (r) => String(r.jenis_kegiatan_id),
  namaBaris: (r) => r.nama_jenis_kegiatan,
};

const TabSatuSehatRL311 = ({ user }) => (
  <TabSatuSehatRL konfig={KONFIG_RL311} user={user} />
);

export default TabSatuSehatRL311;
