// Tab SATUSEHAT RL 3.4 Pengunjung. Dipanggil dari ../RL34.js.
// Memakai komponen generik Shared/SatuSehat/TabSatuSehatRL.js; backend
// GET/POST /apisirs6v2/rltigatitikempatsatusehat (+ /pratinjau).
// SATUSEHAT mengirim satu baris (new_visitors, returning_visitors, total_visitors);
// ditampilkan seperti tab SIRS: baris per jenis pengunjung + Total.
import React from "react";
import TabSatuSehatRL from "../../Shared/SatuSehat/TabSatuSehatRL";

const KONFIG_RL34 = {
  judul: "RL 3.4 Pengunjung",
  url: "/apisirs6v2/rltigatitikempatsatusehat",
  labelJenis: "Jenis Pengunjung",
  satuan: "jenis pengunjung",
  kolom: ["jumlah"],
  kepala: [{ label: "Jumlah" }],
  // kolom Jenis Pengunjung lebar, kolom Jumlah sempit
  lebarJenis: "75%",
  lebarKolom: "180px",
  subKepala: [],
  // nama jenis pengunjung sama dengan master SIRS RL 3.4
  ubahBaris: (r) => [
    { jenis: "Pengunjung Baru", jumlah: r.new_visitors },
    { jenis: "Pengunjung Lama", jumlah: r.returning_visitors },
  ],
  kunciBaris: (r) => r.jenis,
  namaBaris: (r) => r.jenis,
};

const TabSatuSehatRL34 = ({ user }) => (
  <TabSatuSehatRL konfig={KONFIG_RL34} user={user} />
);

export default TabSatuSehatRL34;
