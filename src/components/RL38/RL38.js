// Halaman RL38: tab SIRS (Manual/) & tab SATUSEHAT (SATUSEHAT/).
// ON/OFF tiap tab diatur di tabel tab_menu_rl (kode_rl = 'RL38').
import React from "react";
import TabMenuRL from "../Shared/TabMenuRL";
import RL38Manual from "./Manual/RL38Manual";
import TabSatuSehat from "./SATUSEHAT/TabSatuSehatRL38";

const RL38 = () => (
  <TabMenuRL
    kodeRL="RL38"
    judul="RL 3.8 Laboratorium"
    Manual={RL38Manual}
    SatuSehat={TabSatuSehat}
  />
);

export default RL38;
