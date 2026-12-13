// Halaman RL33: tab SIRS (Manual/) & tab SATUSEHAT (SATUSEHAT/).
// ON/OFF tiap tab diatur di tabel tab_menu_rl (kode_rl = 'RL33').
import React from "react";
import TabMenuRL from "../Shared/TabMenuRL";
import RL33Manual from "./Manual/RL33Manual";
import TabSatuSehat from "./SATUSEHAT/TabSatuSehatRL33";

const RL33 = () => (
  <TabMenuRL
    kodeRL="RL33"
    judul="RL 3.3 Rawat Darurat"
    Manual={RL33Manual}
    SatuSehat={TabSatuSehat}
  />
);

export default RL33;
