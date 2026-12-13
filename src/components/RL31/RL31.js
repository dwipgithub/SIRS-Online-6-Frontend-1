// Halaman RL31: tab SIRS (Manual/) & tab SATUSEHAT (SATUSEHAT/).
// ON/OFF tiap tab diatur di tabel tab_menu_rl (kode_rl = 'RL31').
import React from "react";
import TabMenuRL from "../Shared/TabMenuRL";
import RL31Manual from "./Manual/RL31Manual";
import TabSatuSehat from "./SATUSEHAT/TabSatuSehatRL31";

const RL31 = () => (
  <TabMenuRL
    kodeRL="RL31"
    judul="RL 3.1 Indikator Pelayanan"
    Manual={RL31Manual}
    SatuSehat={TabSatuSehat}
  />
);

export default RL31;
