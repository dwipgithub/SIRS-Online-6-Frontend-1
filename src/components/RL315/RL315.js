// Halaman RL315: tab SIRS (Manual/) & tab SATUSEHAT (SATUSEHAT/).
// ON/OFF tiap tab diatur di tabel tab_menu_rl (kode_rl = 'RL315').
import React from "react";
import TabMenuRL from "../Shared/TabMenuRL";
import RL315Manual from "./Manual/RL315Manual";
import TabSatuSehat from "./SATUSEHAT/TabSatuSehatRL315";

const RL315 = () => (
  <TabMenuRL
    kodeRL="RL315"
    judul="RL 3.15 Kesehatan Jiwa"
    Manual={RL315Manual}
    SatuSehat={TabSatuSehat}
  />
);

export default RL315;
