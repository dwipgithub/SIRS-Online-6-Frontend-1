// Halaman RL317: tab SIRS (Manual/) & tab SATUSEHAT (SATUSEHAT/).
// ON/OFF tiap tab diatur di tabel tab_menu_rl (kode_rl = 'RL317').
import React from "react";
import TabMenuRL from "../Shared/TabMenuRL";
import RL317Manual from "./Manual/RL317Manual";
import TabSatuSehat from "./SATUSEHAT/TabSatuSehatRL317";

const RL317 = () => (
  <TabMenuRL
    kodeRL="RL317"
    judul="RL 3.17 Farmasi Pengadaan Obat"
    Manual={RL317Manual}
    SatuSehat={TabSatuSehat}
  />
);

export default RL317;
