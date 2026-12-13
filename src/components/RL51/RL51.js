// Halaman RL51: tab SIRS (Manual/) & tab SATUSEHAT (SATUSEHAT/).
// ON/OFF tiap tab diatur di tabel tab_menu_rl (kode_rl = 'RL51').
import React from "react";
import TabMenuRL from "../Shared/TabMenuRL";
import RL51Manual from "./Manual/RL51Manual";
import TabSatuSehat from "./SATUSEHAT/TabSatuSehatRL51";

const RL51 = () => (
  <TabMenuRL
    kodeRL="RL51"
    judul="RL 5.1 Morbiditas Pasien Rawat Jalan"
    Manual={RL51Manual}
    SatuSehat={TabSatuSehat}
  />
);

export default RL51;
