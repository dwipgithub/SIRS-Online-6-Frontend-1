// Kerangka RL41: tab SIRS (Manual/) & tab SATUSEHAT (SATUSEHAT/).
// Struktur sama dengan RL34/RL51.
import React, { useState, useEffect } from "react";
import axios from "axios";
import jwt_decode from "jwt-decode";
import { useNavigate } from "react-router-dom";
import { useCSRFTokenContext } from "../Context/CSRFTokenContext";
import { getStatusSatset } from "../../api/status_satset.js";
import drape from "../Shared/PageDrape.module.css";
import style from "../Shared/TabRL.module.css";
import RL41Manual from "./Manual/RL41Manual";
import TabSatuSehat from "./SATUSEHAT/TabSatuSehatRL41";
import { bisaPilihBanyakRS } from "../../utils/peran";

const JUDUL = "RL 4.1 Morbiditas Pasien Rawat Inap";

// Tab SIRS | SATUSEHAT. Tab SATUSEHAT muncul untuk RS yang status SATUSEHAT-nya
// aktif, serta untuk Dinkes Provinsi, Dinkes Kab/Kota & Kemenkes (baca saja).
const RL41 = () => {
  const [activeTab, setActiveTab] = useState("tab1");
  const { CSRFToken } = useCSRFTokenContext();
  const [user, setUser] = useState({});
  const [statusSatset, setStatusSatset] = useState(0);
  const navigate = useNavigate();

  useEffect(() => {
    const muat = async () => {
      try {
        const response = await axios.get("/apisirs6v2/token", {
          headers: { "XSRF-TOKEN": CSRFToken },
        });
        const token = response.data.accessToken;
        setUser(jwt_decode(token));
        setStatusSatset(await getStatusSatset(token));
      } catch (error) {
        if (error.response) navigate("/");
      }
    };
    muat();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div
      className={`container ${drape.drape}`}
      style={{ marginTop: "70px", marginBottom: "70px" }}
    >
      <div className="row">
        <div className="col-md-12">
          <h4>
            <span style={{ color: "gray" }}>{JUDUL}</span>
          </h4>
          <ul className="nav nav-tabs">
            <li className="nav-item">
              <button
                className={`nav-link ${activeTab === "tab1" ? "active" : ""}`}
                onClick={() => setActiveTab("tab1")}
              >
                SIRS
              </button>
            </li>
            {((user.jenisUserId === 4 && statusSatset === 1) || bisaPilihBanyakRS(user)) && (
              <li className="nav-item">
                <button
                  className={`nav-link ${activeTab === "tab2" ? "active" : ""}`}
                  onClick={() => setActiveTab("tab2")}
                >
                  SATUSEHAT
                </button>
              </li>
            )}
          </ul>
        </div>
      </div>

      <div className="tab-content mt-3">
        <div className={`tab-pane fade ${activeTab === "tab1" ? "show active" : ""}`}>
          <div className={style.card}>
            <RL41Manual />
          </div>
        </div>
        <div className={`tab-pane fade ${activeTab === "tab2" ? "show active" : ""}`}>
          <div className={style.card}>
            {activeTab === "tab2" && <TabSatuSehat user={user} />}
          </div>
        </div>
      </div>
    </div>
  );
};

export default RL41;
