// Halaman RL310: tab SIRS (Manual/) & tab SATUSEHAT (SATUSEHAT/).
// ON/OFF tiap tab diatur di tabel tab_menu_rl (kode_rl = 'RL310').
import React from "react";
import TabMenuRL from "../Shared/TabMenuRL";
import RL310Manual from "./Manual/RL310Manual";
import TabSatuSehat from "./SATUSEHAT/TabSatuSehatRL310";

const RL310 = () => (
  <TabMenuRL
    kodeRL="RL310"
    judul="RL 3.10 Rujukan"
    Manual={RL310Manual}
    SatuSehat={TabSatuSehat}
  />
);

export default RL310;
