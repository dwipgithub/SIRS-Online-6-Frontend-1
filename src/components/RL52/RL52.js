// Halaman RL52: tab SIRS (Manual/) & tab SATUSEHAT (SATUSEHAT/).
// ON/OFF tiap tab diatur di tabel tab_menu_rl (kode_rl = 'RL52').
import React from "react";
import TabMenuRL from "../Shared/TabMenuRL";
import RL52Manual from "./Manual/RL52Manual";
import TabSatuSehat from "./SATUSEHAT/TabSatuSehatRL52";

const RL52 = () => (
  <TabMenuRL
    kodeRL="RL52"
    judul="RL 5.2 10 Besar Kasus Baru Penyakit Rawat Jalan"
    Manual={RL52Manual}
    SatuSehat={TabSatuSehat}
  />
);

export default RL52;
