// Kerangka halaman RL: tab SIRS (Manual) & tab SATUSEHAT.
// Tiap tab dapat di-ON/OFF-kan per RL lewat tabel tab_menu_rl di database.
import React, { useState, useEffect } from "react";
import axios from "axios";
import jwt_decode from "jwt-decode";
import { useNavigate } from "react-router-dom";
import { useCSRFTokenContext } from "../Context/CSRFTokenContext";
import { getStatusSatset } from "../../api/status_satset.js";
import { getTabMenuRL } from "../../api/tab_menu_rl.js";
import drape from "./PageDrape.module.css";
import style from "./TabRL.module.css";
import { bisaPilihBanyakRS } from "../../utils/peran";

// kodeRL     : kode di tabel tab_menu_rl, mis. "RL32"
// judul      : judul halaman
// Manual     : komponen isi tab SIRS
// SatuSehat  : komponen isi tab SATUSEHAT (menerima prop user)
// tanpaKartu : true bila isi tab tidak dibungkus kartu (RL34)
const TabMenuRL = ({ kodeRL, judul, Manual, SatuSehat, tanpaKartu = false }) => {
  const { CSRFToken } = useCSRFTokenContext();
  const navigate = useNavigate();
  const [user, setUser] = useState({});
  const [statusSatset, setStatusSatset] = useState(0);
  const [tabMenu, setTabMenu] = useState({ sirs_manual: true, satusehat: true });
  const [siap, setSiap] = useState(false);
  const [activeTab, setActiveTab] = useState(null);

  useEffect(() => {
    const muat = async () => {
      try {
        const response = await axios.get("/apisirs6v2/token", {
          headers: { "XSRF-TOKEN": CSRFToken },
        });
        const token = response.data.accessToken;
        setUser(jwt_decode(token));
        const [status, menu] = await Promise.all([
          getStatusSatset(token),
          getTabMenuRL(token, kodeRL),
        ]);
        setStatusSatset(status);
        setTabMenu(menu);
        setSiap(true);
      } catch (error) {
        if (error.response) navigate("/");
      }
    };
    muat();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const tampilSirs = tabMenu.sirs_manual;
  // Tab SATUSEHAT: harus ON di tab_menu_rl, lalu tampil untuk RS yang status
  // SATUSEHAT-nya aktif, serta Dinkes Provinsi/Kab/Kota & Kemenkes (baca saja).
  const tampilSatset =
    tabMenu.satusehat &&
    ((user.jenisUserId === 4 && statusSatset === 1) || bisaPilihBanyakRS(user));
  const tab = activeTab ?? (tampilSirs ? "tab1" : tampilSatset ? "tab2" : null);

  const kartu = (isi) => (tanpaKartu ? isi : <div className={style.card}>{isi}</div>);

  return (
    <div
      className={`container ${drape.drape}`}
      style={{ marginTop: "70px", marginBottom: "70px" }}
    >
      <div className="row">
        <div className="col-md-12">
          <h4>
            <span style={{ color: "gray" }}>{judul}</span>
          </h4>
          {siap && (tampilSirs || tampilSatset) && (
            <ul className="nav nav-tabs">
              {tampilSirs && (
                <li className="nav-item">
                  <button
                    className={`nav-link ${tab === "tab1" ? "active" : ""}`}
                    onClick={() => setActiveTab("tab1")}
                  >
                    SIRS
                  </button>
                </li>
              )}
              {tampilSatset && (
                <li className="nav-item">
                  <button
                    className={`nav-link ${tab === "tab2" ? "active" : ""}`}
                    onClick={() => setActiveTab("tab2")}
                  >
                    SATUSEHAT
                  </button>
                </li>
              )}
            </ul>
          )}
        </div>
      </div>

      {siap && !tampilSirs && !tampilSatset && (
        <div className="alert alert-secondary mt-3">
          Menu {judul} sedang tidak tersedia.
        </div>
      )}

      {siap && (
        <div className="tab-content mt-3">
          {tampilSirs && (
            <div className={`tab-pane fade ${tab === "tab1" ? "show active" : ""}`}>
              {kartu(<Manual />)}
            </div>
          )}
          {tampilSatset && (
            <div className={`tab-pane fade ${tab === "tab2" ? "show active" : ""}`}>
              {kartu(tab === "tab2" && <SatuSehat user={user} />)}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default TabMenuRL;
