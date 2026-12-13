// Halaman RL34: tab SIRS (Manual/) & tab SATUSEHAT (SATUSEHAT/).
// ON/OFF tiap tab diatur di tabel tab_menu_rl (kode_rl = 'RL34').
import React from "react";
import "react-toastify/dist/ReactToastify.css";
import "react-confirm-alert/src/react-confirm-alert.css";
import TabMenuRL from "../Shared/TabMenuRL";
import RL34Manual from "./Manual/RL34Manual";
import TabSatuSehat from "./SATUSEHAT/TabSatuSehatRL34";

const RL34 = () => (
  <TabMenuRL
    kodeRL="RL34"
    judul="RL. 3.4 Pengunjung"
    Manual={RL34Manual}
    SatuSehat={TabSatuSehat}
    tanpaKartu
  />
);

export default RL34;
