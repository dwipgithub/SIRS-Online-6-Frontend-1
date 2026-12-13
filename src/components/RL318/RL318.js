// Halaman RL318: tab SIRS (Manual/) & tab SATUSEHAT (SATUSEHAT/).
// ON/OFF tiap tab diatur di tabel tab_menu_rl (kode_rl = 'RL318').
import React from "react";
import TabMenuRL from "../Shared/TabMenuRL";
import RL318Manual from "./Manual/RL318Manual";
import TabSatuSehat from "./SATUSEHAT/TabSatuSehatRL318";

const RL318 = () => (
  <TabMenuRL
    kodeRL="RL318"
    judul="RL 3.18 Farmasi Resep"
    Manual={RL318Manual}
    SatuSehat={TabSatuSehat}
  />
);

export default RL318;
