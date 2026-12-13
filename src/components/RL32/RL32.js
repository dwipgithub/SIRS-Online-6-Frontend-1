// Halaman RL32: tab SIRS (Manual/) & tab SATUSEHAT (SATUSEHAT/).
// ON/OFF tiap tab diatur di tabel tab_menu_rl (kode_rl = 'RL32').
import React from "react";
import TabMenuRL from "../Shared/TabMenuRL";
import RL32Manual from "./Manual/RL32Manual";
import TabSatuSehat from "./SATUSEHAT/TabSatuSehatRL32";

const RL32 = () => (
  <TabMenuRL
    kodeRL="RL32"
    judul="RL. 3.2 Rawat Inap"
    Manual={RL32Manual}
    SatuSehat={TabSatuSehat}
  />
);

export default RL32;
