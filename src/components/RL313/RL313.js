// Halaman RL313: tab SIRS (Manual/) & tab SATUSEHAT (SATUSEHAT/).
// ON/OFF tiap tab diatur di tabel tab_menu_rl (kode_rl = 'RL313').
import React from "react";
import TabMenuRL from "../Shared/TabMenuRL";
import RL313Manual from "./Manual/RL313Manual";
import TabSatuSehat from "./SATUSEHAT/TabSatuSehatRL313";

const RL313 = () => (
  <TabMenuRL
    kodeRL="RL313"
    judul="RL 3.13 Rehabilitasi Medik"
    Manual={RL313Manual}
    SatuSehat={TabSatuSehat}
  />
);

export default RL313;
