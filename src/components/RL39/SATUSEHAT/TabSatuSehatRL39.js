// Tab SATUSEHAT RL 3.9 Radiologi. Dipanggil dari ../RL39.js (sudah dibungkus card).
// Memakai komponen generik Shared/SatuSehat/TabSatuSehatRL.js; backend
// GET/POST /apisirs6v2/rltigatitiksembilansatusehat (+ /pratinjau).
// SATUSEHAT mengirim label "Induk" dan "Induk.Rincian"; induk yang punya rincian
// tampil tebal & tidak ikut Total (agar tidak terhitung dua kali).
import React from "react";
import TabSatuSehatRL from "../../Shared/SatuSehat/TabSatuSehatRL";

const namaKegiatan = (r) => String(r.jenis_kegiatan || "");

const KONFIG_RL39 = {
  judul: "RL 3.9 Radiologi",
  url: "/apisirs6v2/rltigatitiksembilansatusehat",
  labelJenis: "Jenis Kegiatan",
  satuan: "jenis kegiatan",
  kolom: ["jumlah"],
  kepala: [{ label: "Jumlah" }],
  subKepala: [],
  lebarJenis: "75%",
  lebarKolom: "180px",
  barisInduk: (r, semua) =>
    !namaKegiatan(r).includes(".") &&
    semua.some(
      (x) =>
        x.rs_id === r.rs_id && namaKegiatan(x).startsWith(`${namaKegiatan(r)}.`)
    ),
  kunciBaris: (r) => namaKegiatan(r),
  // "Radiodiagnostik.CT Scan" ditampilkan menjorok sebagai "CT Scan"
  namaBaris: (r) => {
    const nama = namaKegiatan(r);
    const titik = nama.indexOf(".");
    return titik > 0 ? `    ${nama.slice(titik + 1)}` : nama;
  },
};

const TabSatuSehatRL39 = ({ user }) => (
  <TabSatuSehatRL konfig={KONFIG_RL39} user={user} />
);

export default TabSatuSehatRL39;
