// Halaman RL319: tab SIRS (Manual/) & tab SATUSEHAT (SATUSEHAT/).
// ON/OFF tiap tab diatur di tabel tab_menu_rl (kode_rl = 'RL319').
import React from "react";
import TabMenuRL from "../Shared/TabMenuRL";
import RL319Manual from "./Manual/RL319Manual";
import TabSatuSehat from "./SATUSEHAT/TabSatuSehatRL319";

const RL319 = () => (
  <TabMenuRL
    kodeRL="RL319"
    judul="RL 3.19 Cara Bayar"
    Manual={RL319Manual}
    SatuSehat={TabSatuSehat}
  />
);

export default RL319;
