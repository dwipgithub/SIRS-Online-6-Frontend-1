// Halaman RL53: tab SIRS (Manual/) & tab SATUSEHAT (SATUSEHAT/).
// ON/OFF tiap tab diatur di tabel tab_menu_rl (kode_rl = 'RL53').
import React from "react";
import TabMenuRL from "../Shared/TabMenuRL";
import RL53Manual from "./Manual/RL53Manual";
import TabSatuSehat from "./SATUSEHAT/TabSatuSehatRL53";

const RL53 = () => (
  <TabMenuRL
    kodeRL="RL53"
    judul="RL 5.3 10 Besar Kunjungan Penyakit Rawat Jalan"
    Manual={RL53Manual}
    SatuSehat={TabSatuSehat}
  />
);

export default RL53;
