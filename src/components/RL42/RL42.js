// Halaman RL42: tab SIRS (Manual/) & tab SATUSEHAT (SATUSEHAT/).
// ON/OFF tiap tab diatur di tabel tab_menu_rl (kode_rl = 'RL42').
import React from "react";
import TabMenuRL from "../Shared/TabMenuRL";
import RL42Manual from "./Manual/RL42Manual";
import TabSatuSehat from "./SATUSEHAT/TabSatuSehatRL42";

const RL42 = () => (
  <TabMenuRL
    kodeRL="RL42"
    judul="RL 4.2 10 Besar Penyakit Rawat Inap"
    Manual={RL42Manual}
    SatuSehat={TabSatuSehat}
  />
);

export default RL42;
