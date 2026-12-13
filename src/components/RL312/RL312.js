// Halaman RL312: tab SIRS (Manual/) & tab SATUSEHAT (SATUSEHAT/).
// ON/OFF tiap tab diatur di tabel tab_menu_rl (kode_rl = 'RL312').
import React from "react";
import TabMenuRL from "../Shared/TabMenuRL";
import RL312Manual from "./Manual/RL312Manual";
import TabSatuSehat from "./SATUSEHAT/TabSatuSehatRL312";

const RL312 = () => (
  <TabMenuRL
    kodeRL="RL312"
    judul="RL 3.12 Pembedahan"
    Manual={RL312Manual}
    SatuSehat={TabSatuSehat}
  />
);

export default RL312;
