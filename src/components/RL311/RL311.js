// Halaman RL311: tab SIRS (Manual/) & tab SATUSEHAT (SATUSEHAT/).
// ON/OFF tiap tab diatur di tabel tab_menu_rl (kode_rl = 'RL311').
import React from "react";
import TabMenuRL from "../Shared/TabMenuRL";
import RL311Manual from "./Manual/RL311Manual";
import TabSatuSehat from "./SATUSEHAT/TabSatuSehatRL311";

const RL311 = () => (
  <TabMenuRL
    kodeRL="RL311"
    judul="RL 3.11 Gigi Dan Mulut"
    Manual={RL311Manual}
    SatuSehat={TabSatuSehat}
  />
);

export default RL311;
