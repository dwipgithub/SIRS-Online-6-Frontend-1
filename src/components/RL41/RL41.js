// Halaman RL41: tab SIRS (Manual/) & tab SATUSEHAT (SATUSEHAT/).
// ON/OFF tiap tab diatur di tabel tab_menu_rl (kode_rl = 'RL41').
import React from "react";
import TabMenuRL from "../Shared/TabMenuRL";
import RL41Manual from "./Manual/RL41Manual";
import TabSatuSehat from "./SATUSEHAT/TabSatuSehatRL41";

const RL41 = () => (
  <TabMenuRL
    kodeRL="RL41"
    judul="RL 4.1 Morbiditas Pasien Rawat Inap"
    Manual={RL41Manual}
    SatuSehat={TabSatuSehat}
  />
);

export default RL41;
