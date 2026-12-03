// Tab SATUSEHAT RL 3.10 Rujukan. Dipanggil dari ../RL310.js (sudah dibungkus card).
// Memakai komponen generik Shared/SatuSehat/TabSatuSehatRL.js; backend
// GET/POST /apisirs6v2/rltigatitiksepuluhsatusehat (+ /pratinjau).
// Rincian kolom sama dengan tab SIRS RL 3.10; judul bertingkat tiga di SIRS
// (Rujukan Masuk > Diterima Dari / Dikembalikan Ke) digabung menjadi dua tingkat.
import React from "react";
import TabSatuSehatRL from "../../Shared/SatuSehat/TabSatuSehatRL";

const KONFIG_RL310 = {
  judul: "RL 3.10 Rujukan",
  url: "/apisirs6v2/rltigatitiksepuluhsatusehat",
  labelJenis: "Jenis Spesialisasi",
  satuan: "spesialisasi",
  kolom: [
    "rm_diterima_puskesmas",
    "rm_diterima_rs",
    "rm_diterima_faskes_lain",
    "rm_diterima_total_rm",
    "rm_dikembalikan_puskesmas",
    "rm_dikembalikan_rs",
    "rm_dikembalikan_faskes_lain",
    "rm_dikembalikan_total_rm",
    "keluar_pasien_rujukan",
    "keluar_pasien_datang_sendiri",
    "keluar_total_keluar",
    "keluar_diterima_kembali",
  ],
  kepala: [
    { label: "Rujukan Masuk – Diterima Dari", colSpan: 4 },
    { label: "Rujukan Masuk – Dikembalikan Ke", colSpan: 4 },
    { label: "Dirujuk Keluar", colSpan: 4 },
  ],
  subKepala: [
    "Puskesmas",
    "RS Lain",
    "Faskes Lain",
    "Total Rujukan Masuk",
    "Puskesmas",
    "RS Asal",
    "Faskes Lain",
    "Total Rujukan Masuk Dikembalikan",
    "Pasien Rujukan",
    "Pasien Datang Sendiri",
    "Total Dirujuk Keluar",
    "Diterima Kembali",
  ],
  lebarJenis: "18%",
  kunciBaris: (r) => String(r.jenis_spesialisasi_id),
  namaBaris: (r) => r.jenis_spesialisasi,
};

const TabSatuSehatRL310 = ({ user }) => (
  <TabSatuSehatRL konfig={KONFIG_RL310} user={user} />
);

export default TabSatuSehatRL310;
