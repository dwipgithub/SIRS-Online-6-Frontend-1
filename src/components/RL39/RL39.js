// Halaman RL39: tab SIRS (Manual/) & tab SATUSEHAT (SATUSEHAT/).
// ON/OFF tiap tab diatur di tabel tab_menu_rl (kode_rl = 'RL39').
import React from "react";
import TabMenuRL from "../Shared/TabMenuRL";
import RL39Manual from "./Manual/RL39Manual";
import TabSatuSehat from "./SATUSEHAT/TabSatuSehatRL39";

const RL39 = () => (
  <TabMenuRL
    kodeRL="RL39"
    judul="RL 3.9 Radiologi"
    Manual={RL39Manual}
    SatuSehat={TabSatuSehat}
  />
);

export default RL39;
