// Halaman RL35: tab SIRS (Manual/) & tab SATUSEHAT (SATUSEHAT/).
// ON/OFF tiap tab diatur di tabel tab_menu_rl (kode_rl = 'RL35').
import React from "react";
import TabMenuRL from "../Shared/TabMenuRL";
import RL35Manual from "./Manual/RL35Manual";
import TabSatuSehat from "./SATUSEHAT/TabSatuSehatRL35";

const RL35 = () => (
  <TabMenuRL
    kodeRL="RL35"
    judul="RL 3.5 Kunjungan"
    Manual={RL35Manual}
    SatuSehat={TabSatuSehat}
  />
);

export default RL35;
