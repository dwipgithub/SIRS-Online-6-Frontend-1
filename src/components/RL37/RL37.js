// Halaman RL37: tab SIRS (Manual/) & tab SATUSEHAT (SATUSEHAT/).
// ON/OFF tiap tab diatur di tabel tab_menu_rl (kode_rl = 'RL37').
import React from "react";
import TabMenuRL from "../Shared/TabMenuRL";
import RL37Manual from "./Manual/RL37Manual";
import TabSatuSehat from "./SATUSEHAT/TabSatuSehatRL37";

const RL37 = () => (
  <TabMenuRL
    kodeRL="RL37"
    judul="RL 3.7 Neonatal, Bayi, dan Balita"
    Manual={RL37Manual}
    SatuSehat={TabSatuSehat}
  />
);

export default RL37;
