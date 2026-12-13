// Halaman RL314: tab SIRS (Manual/) & tab SATUSEHAT (SATUSEHAT/).
// ON/OFF tiap tab diatur di tabel tab_menu_rl (kode_rl = 'RL314').
import React from "react";
import TabMenuRL from "../Shared/TabMenuRL";
import RL314Manual from "./Manual/RL314Manual";
import TabSatuSehat from "./SATUSEHAT/TabSatuSehatRL314";

const RL314 = () => (
  <TabMenuRL
    kodeRL="RL314"
    judul="RL 3.14 Pelayanan Khusus"
    Manual={RL314Manual}
    SatuSehat={TabSatuSehat}
  />
);

export default RL314;
