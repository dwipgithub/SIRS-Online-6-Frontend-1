// Halaman RL316: tab SIRS (Manual/) & tab SATUSEHAT (SATUSEHAT/).
// ON/OFF tiap tab diatur di tabel tab_menu_rl (kode_rl = 'RL316').
import React from "react";
import TabMenuRL from "../Shared/TabMenuRL";
import RL316Manual from "./Manual/RL316Manual";
import TabSatuSehat from "./SATUSEHAT/TabSatuSehatRL316";

const RL316 = () => (
  <TabMenuRL
    kodeRL="RL316"
    judul="RL 3.16 Keluarga Berencana"
    Manual={RL316Manual}
    SatuSehat={TabSatuSehat}
  />
);

export default RL316;
