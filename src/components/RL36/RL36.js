// Halaman RL36: tab SIRS (Manual/) & tab SATUSEHAT (SATUSEHAT/).
// ON/OFF tiap tab diatur di tabel tab_menu_rl (kode_rl = 'RL36').
import React from "react";
import TabMenuRL from "../Shared/TabMenuRL";
import RL36Manual from "./Manual/RL36Manual";
import TabSatuSehat from "./SATUSEHAT/TabSatuSehatRL36";

const RL36 = () => (
  <TabMenuRL
    kodeRL="RL36"
    judul="RL 3.6 Kebidanan"
    Manual={RL36Manual}
    SatuSehat={TabSatuSehat}
  />
);

export default RL36;
