// Halaman RL43: tab SIRS (Manual/) & tab SATUSEHAT (SATUSEHAT/).
// ON/OFF tiap tab diatur di tabel tab_menu_rl (kode_rl = 'RL43').
import React from "react";
import TabMenuRL from "../Shared/TabMenuRL";
import RL43Manual from "./Manual/RL43Manual";
import TabSatuSehat from "./SATUSEHAT/TabSatuSehatRL43";

const RL43 = () => (
  <TabMenuRL
    kodeRL="RL43"
    judul="RL 4.3 10 Besar Kematian Penyakit Pasien Rawat Inap"
    Manual={RL43Manual}
    SatuSehat={TabSatuSehat}
  />
);

export default RL43;
