// Tab SATUSEHAT RL 3.8 Laboratorium. Dipanggil dari ../RL38.js (sudah dibungkus card).
// Memakai komponen generik Shared/SatuSehat/TabSatuSehatRL.js; backend
// GET/POST /apisirs6v2/rltigatitikdelapansatusehat (+ /pratinjau).
// Baris dikelompokkan per grup pemeriksaan; kolom sama dengan tab SIRS RL 3.8.
// Rata-rata bisa kosong dari SATUSEHAT (tampil "-") dan tidak dijumlahkan.
import React from "react";
import TabSatuSehatRL from "../../Shared/SatuSehat/TabSatuSehatRL";

const KONFIG_RL38 = {
  judul: "RL 3.8 Laboratorium",
  url: "/apisirs6v2/rltigatitikdelapansatusehat",
  labelJenis: "Pemeriksaan",
  satuan: "pemeriksaan",
  kolom: [
    "jumlah_laki_laki",
    "jumlah_perempuan",
    "rata_rata_laki_laki",
    "rata_rata_perempuan",
  ],
  kepala: [
    { label: "Jumlah Pemeriksaan", colSpan: 2 },
    { label: "Rata-Rata Pemeriksaan", colSpan: 2 },
  ],
  subKepala: ["Laki-Laki", "Perempuan", "Laki-Laki", "Perempuan"],
  desimal: ["rata_rata_laki_laki", "rata_rata_perempuan"],
  tanpaTotal: ["rata_rata_laki_laki", "rata_rata_perempuan"],
  lebarJenis: "40%",
  kelompok: (r) => r.nama_group,
  // "2 Kimia Klinik" = jumlah rincian "2.1 …", "2.2 …" -> tidak ikut Total
  barisInduk: (r) => /^\d+\s/.test(String(r.pemeriksaan || "")),
  kunciBaris: (r) => `${r.nama_group}|${r.pemeriksaan}`,
  namaBaris: (r) => r.pemeriksaan,
};

const TabSatuSehatRL38 = ({ user }) => (
  <TabSatuSehatRL konfig={KONFIG_RL38} user={user} />
);

export default TabSatuSehatRL38;
