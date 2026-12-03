// Tab SIRS RL 3.1 Indikator Pelayanan. Dipanggil dari ../RL31.js
// Indikator (BOR, ALOS, BTO, TOI, NDR, GDR) dihitung backend dari data RL 3.2,
// hasilnya per RS per kelompok jenis pelayanan. Pola filter & tampilan
// multi-RS sama dengan ../../RL32/Manual/RL32Manual.js.
import React, { useState, useEffect, useRef } from "react";
import axios from "axios";
import jwt_decode from "jwt-decode";
import { useNavigate } from "react-router-dom";
import { CheckCircle, ExclamationCircle } from "react-bootstrap-icons";
import style from "./RL31Manual.module.css";
import { ToastContainer, toast } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import { downloadExcel } from "react-export-table-to-excel";
import { useCSRFTokenContext } from "../../Context/CSRFTokenContext";
import FilterSummary from "../../Shared/FilterSummary";
import FilterRLModal, { NAMA_BULAN } from "../../Shared/FilterRLModal";
import useWilayahRS from "../../Shared/useWilayahRS";
import { bisaPilihBanyakRS, isRS } from "../../../utils/peran";

// Batas pilihan RS satu per satu (dikirim lewat URL rsId=A;B;..).
// "Pilih semua" (semuaWilayah=1) tidak terkena batas ini.
const MAKS_PILIH_RS = 100;
// Jumlah RS per halaman tabel
const RS_PER_HALAMAN = 10;

// Periode awal filter: bulan lalu
const sekarang = new Date();
const BULAN_LALU = sekarang.getMonth() === 0 ? 12 : sekarang.getMonth();
const TAHUN_BULAN_LALU =
  sekarang.getMonth() === 0 ? sekarang.getFullYear() - 1 : sekarang.getFullYear();

// Kolom indikator (urutan sama dengan tabel)
const INDIKATOR = ["BOR", "ALOS", "BTO", "TOI", "NDR", "GDR"];

const angka2 = (v) => Number(v || 0).toFixed(2);

const pesanError = (error, cadangan) =>
  (error && error.response && error.response.data && error.response.data.message) ||
  cadangan;

const RL31Manual = () => {
  const [filterLabel, setFilterLabel] = useState([]);
  const [rumahSakit, setRumahSakit] = useState(null); // profil RS sendiri (peran RS)
  // { params, periode, bulan, tahun, jumlahRS } — params: {rsId} atau {semuaWilayah,...}
  const [filterAktif, setFilterAktif] = useState(null);

  const [dataRL, setDataRL] = useState([]);
  const [pagination, setPagination] = useState(null);

  const [memuat, setMemuat] = useState(false);
  const [token, setToken] = useState("");
  const [expire, setExpire] = useState(0);
  const [user, setUser] = useState({});
  const [show, setShow] = useState(false);

  const { CSRFToken } = useCSRFTokenContext();
  const navigate = useNavigate();
  const permintaanAktif = useRef(null);

  useEffect(() => {
    refreshToken();
    return () => permintaanAktif.current && permintaanAktif.current.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const refreshToken = async () => {
    try {
      const config = { headers: { "XSRF-TOKEN": CSRFToken } };
      const resp = await axios.get("/apisirs6v2/token", config);
      setToken(resp.data.accessToken);
      const decoded = jwt_decode(resp.data.accessToken);
      if (isRS(decoded)) showRumahSakit(decoded.satKerId, resp.data.accessToken);
      setExpire(decoded.exp);
      setUser(decoded);
    } catch (err) {
      if (err.response) navigate("/");
    }
  };

  const axiosJWT = axios.create();
  axiosJWT.interceptors.request.use(
    async (config) => {
      const now = new Date();
      if (expire * 1000 < now.getTime()) {
        const config2 = { headers: { "XSRF-TOKEN": CSRFToken } };
        const resp2 = await axios.get("/apisirs6v2/token", config2);
        config.headers.Authorization = `Bearer ${resp2.data.accessToken}`;
        setToken(resp2.data.accessToken);
        const decoded2 = jwt_decode(resp2.data.accessToken);
        setExpire(decoded2.exp);
      }
      return config;
    },
    (error) => Promise.reject(error),
  );

  const wilayah = useWilayahRS({
    user,
    api: axiosJWT,
    token,
    aktif: bisaPilihBanyakRS(user),
  });

  const showRumahSakit = async (rsId, tokenAwal) => {
    try {
      const resp = await axiosJWT.get(`/apisirs6v2/rumahsakit/${rsId}`, {
        headers: { Authorization: `Bearer ${tokenAwal || token}` },
      });
      setRumahSakit(resp.data.data || null);
    } catch (err) {
      setRumahSakit(null);
    }
  };

  // Satu permintaan aktif: permintaan lama dibatalkan bila filter berganti
  const mulaiPermintaan = () => {
    if (permintaanAktif.current) permintaanAktif.current.abort();
    const controller = new AbortController();
    permintaanAktif.current = controller;
    setMemuat(true);
    return controller;
  };

  const selesaiPermintaan = (controller) => {
    if (permintaanAktif.current === controller) {
      permintaanAktif.current = null;
      setMemuat(false);
    }
  };

  const muatData = async (params, periode, page) => {
    const controller = mulaiPermintaan();
    try {
      const resp = await axiosJWT.get("/apisirs6v2/rltigatitiksatu", {
        headers: { Authorization: `Bearer ${token}` },
        params: { ...params, periode, page, limit: RS_PER_HALAMAN },
        signal: controller.signal,
      });
      setDataRL(resp.data.data || []);
      setPagination(resp.data.pagination || null);
    } catch (error) {
      if (axios.isCancel(error)) return;
      toast(pesanError(error, "Gagal mengambil data"), {
        position: toast.POSITION.TOP_RIGHT,
      });
    } finally {
      selesaiPermintaan(controller);
    }
  };

  // Dari modal filter
  const terapkanFilter = ({ rs, semuaWilayah, namaWilayah, bulan, tahun }) => {
    const periode = `${tahun}-${bulan}`;
    const params = semuaWilayah || { rsId: rs.map((r) => r.id).join(";") };

    setFilterAktif({ params, periode, bulan, tahun, jumlahRS: rs.length });
    setDataRL([]);
    setPagination(null);
    setFilterLabel([
      {
        label: "Rumah Sakit",
        value: semuaWilayah
          ? `Semua RS di ${namaWilayah} (${rs.length})`
          : rs.length <= 3
          ? rs.map((r) => r.nama).join(", ")
          : `${rs.length} rumah sakit`,
      },
      { label: "Periode", value: periode },
    ]);
    setShow(false);
    muatData(params, periode, 1);
  };

  // Peran selain RS melihat banyak RS: ada kolom Nama RS
  const denganRS = bisaPilihBanyakRS(user);

  // Unduh data yang sedang tampil (halaman ini)
  const handleDownloadExcel = () => {
    if (!filterAktif) {
      toast("Terapkan filter terlebih dahulu", { position: toast.POSITION.TOP_RIGHT });
      return;
    }
    const kolomRS = denganRS ? ["Kode RS", "Nama RS"] : [];
    const header = ["No", ...kolomRS, "Jenis Pelayanan", ...INDIKATOR];
    const body = dataRL.map((item, index) => [
      index + 1,
      ...(denganRS ? [item.rs_id || "", item.nama_rs || ""] : []),
      item.nama_kelompok_jenis_pelayanan || "",
      ...INDIKATOR.map((k) => angka2(item[k])),
    ]);

    downloadExcel({
      fileName: `RL 3.1 Indikator Pelayanan - ${NAMA_BULAN[filterAktif.bulan - 1]} ${filterAktif.tahun}`,
      sheet: "RL31",
      tablePayload: { header, body },
    });
  };

  const halaman = pagination ? pagination.page : 1;
  const totalHalaman = pagination ? pagination.totalHalaman : 0;
  const nomorAwalRS = (halaman - 1) * RS_PER_HALAMAN;
  const adaIsi = dataRL.length > 0;
  const jumlahKolom = 2 + INDIKATOR.length + (denganRS ? 1 : 0);

  return (
    // Isi tab SIRS; wadah halaman, judul & animasi ada di ../RL31.js
    <div>
      <ToastContainer />
      <FilterRLModal
        show={show}
        onHide={() => setShow(false)}
        onApply={terapkanFilter}
        judul="RL 3.1 Indikator Pelayanan"
        user={user}
        w={wilayah}
        rumahSakitSendiri={rumahSakit}
        maksPilih={MAKS_PILIH_RS}
        bulanAwal={filterAktif ? filterAktif.bulan : BULAN_LALU}
        tahunAwal={filterAktif ? filterAktif.tahun : TAHUN_BULAN_LALU}
      />

      <div className="row">
        <div className="col-md-12">
          <div style={{ marginBottom: "10px" }}>
            <button
              className="btn"
              style={{
                fontSize: "18px",
                backgroundColor: "#779D9E",
                color: "#FFFFFF",
              }}
              onClick={() => setShow(true)}
            >
              Filter
            </button>
            <button
              className="btn"
              style={{
                fontSize: "18px",
                marginLeft: "5px",
                backgroundColor: "#779D9E",
                color: "#FFFFFF",
              }}
              onClick={handleDownloadExcel}
              disabled={!filterAktif || !adaIsi}
            >
              Download
            </button>
          </div>

          <div>
            <FilterSummary items={filterLabel} />
          </div>

          {denganRS && pagination && (
            <div className={style.stats}>
              <div className={style.stat}>
                <span className={style.statValue}>{pagination.rsDipilih}</span>
                <span className={style.statLabel}>RS dipilih</span>
              </div>
              <div className={`${style.stat} ${style.statOk}`}>
                <CheckCircle size={16} />
                <span className={style.statValue}>{pagination.totalRS}</span>
                <span className={style.statLabel}>sudah mengisi</span>
              </div>
              <div className={`${style.stat} ${style.statWarn}`}>
                <ExclamationCircle size={16} />
                <span className={style.statValue}>{pagination.rsTanpaData}</span>
                <span className={style.statLabel}>belum mengisi</span>
              </div>
            </div>
          )}

          <div className="mt-3">
            <div
              className={`${style["table-container"]} ${memuat ? style.memuat : ""}`}
              aria-busy={memuat}
            >
              <table className={style.rlTable}>
                <thead>
                  <tr>
                    <th style={{ width: "5%" }}>No.</th>
                    {denganRS && <th style={{ width: "22%" }}>Nama RS</th>}
                    <th>Jenis Pelayanan</th>
                    {INDIKATOR.map((k) => (
                      <th key={k} style={{ width: "9%" }}>
                        {k}
                      </th>
                    ))}
                  </tr>
                </thead>

                <tbody>
                  {filterAktif && !memuat && !adaIsi && (
                    <tr>
                      <td colSpan={jumlahKolom} className={style.kosong}>
                        Belum ada data untuk filter ini
                      </td>
                    </tr>
                  )}

                  {dataRL.map((item, idx) => {
                    const rsAwal =
                      denganRS && idx > 0 && dataRL[idx - 1].rs_id !== item.rs_id;
                    return (
                      <tr
                        key={`${item.rs_id}-${item.kelompok_jenis_pelayanan_id}-${item.periode}-${idx}`}
                        className={rsAwal ? style["rs-awal"] : undefined}
                      >
                        <td className={style.angka}>{idx + 1}</td>
                        {denganRS && (
                          <td className={style["nama-rs"]}>
                            {item.nama_rs || "Rumah sakit"}
                            <small>{item.rs_id}</small>
                          </td>
                        )}
                        <td>{item.nama_kelompok_jenis_pelayanan || ""}</td>
                        {INDIKATOR.map((k) => (
                          <td key={k} className={style.angka}>
                            {angka2(item[k])}
                          </td>
                        ))}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {totalHalaman > 1 && (
              <nav className={style.pagination} aria-label="Halaman rumah sakit">
                <span className={style["pagination-info"]}>
                  RS {nomorAwalRS + 1}–
                  {Math.min(nomorAwalRS + RS_PER_HALAMAN, pagination.totalRS)} dari{" "}
                  {pagination.totalRS} RS berdata
                </span>
                <div className={style["pagination-tombol"]}>
                  <button
                    type="button"
                    className="btn"
                    disabled={halaman <= 1 || memuat}
                    onClick={() => muatData(filterAktif.params, filterAktif.periode, halaman - 1)}
                  >
                    ‹ Sebelumnya
                  </button>
                  <span className={style["pagination-halaman"]}>
                    Halaman {halaman} / {totalHalaman}
                  </span>
                  <button
                    type="button"
                    className="btn"
                    disabled={halaman >= totalHalaman || memuat}
                    onClick={() => muatData(filterAktif.params, filterAktif.periode, halaman + 1)}
                  >
                    Berikutnya ›
                  </button>
                </div>
              </nav>
            )}
            {denganRS && adaIsi && (
              <div className={style.info}>
                Indikator dihitung dari data RL 3.2 masing-masing rumah sakit.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default RL31Manual;
