import React, { useState, useEffect, useRef } from "react";
import axios from "axios";
import jwt_decode from "jwt-decode";
import { useNavigate, Link } from "react-router-dom";
import { CheckCircle, ExclamationCircle } from "react-bootstrap-icons";
import style from "./RL317Manual.module.css";
import { ToastContainer, toast } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import { confirmAlert } from "react-confirm-alert";
import "react-confirm-alert/src/react-confirm-alert.css";
import Table from "react-bootstrap/Table";
import { downloadExcel } from "react-export-table-to-excel";
import { useCSRFTokenContext } from "../../Context/CSRFTokenContext";
import FilterSummary from "../../Shared/FilterSummary";
import FilterRLModal from "../../Shared/FilterRLModal";
import useWilayahRS from "../../Shared/useWilayahRS";
import { bisaInputData, bisaPilihBanyakRS, isRS } from "../../../utils/peran";

// Batas dari backend (middleware/AksesRL.js): pilihan RS satu per satu
// dikirim lewat URL (rsId=A;B;..), jadi dibatasi. "Pilih semua"
// (semuaWilayah=1) tidak terkena batas ini.
const MAKS_PILIH_RS = 100;
// Jumlah RS per halaman tabel (pagination per RS di backend)
const RS_PER_HALAMAN = 10;
// RL 3.17 tahunan: periode awal filter = tahun lalu
const TAHUN_AWAL = new Date().getFullYear() - 1;

const pesanError = (error, cadangan) =>
  (error && error.response && error.response.data && error.response.data.message) ||
  cadangan;

const RL317Manual = () => {
  const [filterLabel, setFilterLabel] = useState([]);
  const [rumahSakit, setRumahSakit] = useState(null); // profil RS sendiri (peran RS)
  // { params, periode, tahun, jumlahRS } — params: {rsId} atau {semuaWilayah,...}
  const [filterAktif, setFilterAktif] = useState(null);

  const [dataRL, setDataRL] = useState([]);
  const [total, setTotal] = useState(null);
  const [pagination, setPagination] = useState(null);

  const [memuat, setMemuat] = useState(false);
  const [token, setToken] = useState("");
  const [expire, setExpire] = useState("");
  const [show, setShow] = useState(false);
  const [user, setUser] = useState({});
  const navigate = useNavigate();
  const { CSRFToken } = useCSRFTokenContext();
  const permintaanAktif = useRef(null);

  useEffect(() => {
    refreshToken();
    return () => permintaanAktif.current && permintaanAktif.current.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const refreshToken = async () => {
    try {
      const customConfig = {
        headers: {
          "XSRF-TOKEN": CSRFToken,
        },
      };
      const response = await axios.get("/apisirs6v2/token", customConfig);
      setToken(response.data.accessToken);
      const decoded = jwt_decode(response.data.accessToken);
      if (isRS(decoded)) showRumahSakit(decoded.satKerId, response.data.accessToken);
      setExpire(decoded.exp);
      setUser(decoded);
    } catch (error) {
      if (error.response) {
        navigate("/");
      }
    }
  };

  const axiosJWT = axios.create();
  axiosJWT.interceptors.request.use(
    async (config) => {
      const currentDate = new Date();
      if (expire * 1000 < currentDate.getTime()) {
        const customConfig = {
          headers: {
            "XSRF-TOKEN": CSRFToken,
          },
        };
        const response = await axios.get("/apisirs6v2/token", customConfig);
        config.headers.Authorization = `Bearer ${response.data.accessToken}`;
        setToken(response.data.accessToken);
        const decoded = jwt_decode(response.data.accessToken);
        setExpire(decoded.exp);
      }
      return config;
    },
    (error) => {
      return Promise.reject(error);
    },
  );

  const wilayah = useWilayahRS({
    user,
    api: axiosJWT,
    token,
    aktif: bisaPilihBanyakRS(user),
  });

  const showRumahSakit = async (id, tokenAwal) => {
    try {
      const response = await axiosJWT.get("/apisirs6v2/rumahsakit/" + id, {
        headers: {
          Authorization: `Bearer ${tokenAwal || token}`,
        },
      });
      setRumahSakit(response.data.data);
    } catch (error) {}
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
      const results = await axiosJWT.get("/apisirs6v2/rltigatitiktujuhbelas", {
        headers: { Authorization: `Bearer ${token}` },
        params: { ...params, periode, page, limit: RS_PER_HALAMAN },
        signal: controller.signal,
      });
      setDataRL(results.data.data || []);
      setTotal(results.data.total || null);
      setPagination(results.data.pagination || null);
    } catch (error) {
      if (axios.isCancel(error)) return;
      toast(pesanError(error, "Gagal mengambil data"), {
        position: toast.POSITION.TOP_RIGHT,
      });
    } finally {
      selesaiPermintaan(controller);
    }
  };

  // Dari modal filter (periodeTahunan: bulan = null)
  const terapkanFilter = ({ rs, semuaWilayah, namaWilayah, tahun }) => {
    const periode = String(tahun);
    const params = semuaWilayah || { rsId: rs.map((r) => r.id).join(";") };
    const filter = { params, periode, tahun, jumlahRS: rs.length };

    setFilterAktif(filter);
    setDataRL([]);
    setTotal(null);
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

  const deleteRL = async (id) => {
    const customConfig = {
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
        "XSRF-TOKEN": CSRFToken,
      },
    };
    try {
      await axiosJWT.delete(
        `/apisirs6v2/rltigatitiktujuhbelas/${id}`,
        customConfig,
      );
      toast("Data Berhasil Dihapus", {
        position: toast.POSITION.TOP_RIGHT,
      });
      // muat ulang agar total & pagination ikut diperbarui
      muatData(filterAktif.params, filterAktif.periode, (pagination && pagination.page) || 1);
    } catch (error) {
      console.log(error);
      toast("Data Gagal Dihapus", {
        position: toast.POSITION.TOP_RIGHT,
      });
    }
  };

  const deleteConfirmation = (id) => {
    confirmAlert({
      title: "",
      message: "Yakin data yang dipilih akan dihapus? ",
      buttons: [
        {
          label: "Yes",
          onClick: () => {
            deleteRL(id);
          },
        },
        {
          label: "No",
        },
      ],
    });
  };

  // Peran selain RS melihat banyak RS: kolom ke-2 berisi Nama RS (bukan Aksi)
  const denganRS = bisaPilihBanyakRS(user);

  // Unduh data yang sedang tampil (halaman aktif) beserta baris TOTAL
  function handleDownloadExcel() {
    if (!filterAktif || dataRL.length === 0) {
      toast("Belum ada data untuk diunduh", { position: toast.POSITION.TOP_RIGHT });
      return;
    }
    const header = [
      ...(denganRS ? ["Kode RS", "Nama RS"] : []),
      "No Golongan Obat",
      "Golongan Obat",
      "JUMLAH ITEM OBAT",
      "JUMLAH ITEM OBAT YANG TERSEDIA DI RUMAH SAKIT",
    ];

    const body = dataRL.map((value) => [
      ...(denganRS ? [value.rs_id, value.nama_rs || ""] : []),
      value.no_golongan_obat,
      value.nama_golongan_obat,
      value.jumlah_item_obat,
      value.jumlah_item_obat_rs,
    ]);
    if (total) {
      body.push([
        ...(denganRS ? ["", ""] : []),
        "99",
        "TOTAL",
        total.jumlah_item_obat,
        total.jumlah_item_obat_rs,
      ]);
    }

    downloadExcel({
      fileName: `RL317-Farmasi Pengadaan Obat ${filterAktif.tahun}`,
      sheet: "Farmasi Pengadaan Obat",
      tablePayload: {
        header,
        body: body,
      },
    });
  }

  const halaman = pagination ? pagination.page : 1;
  const totalHalaman = pagination ? pagination.totalHalaman : 0;
  const nomorAwalRS = (halaman - 1) * RS_PER_HALAMAN;
  const adaIsi = dataRL.length > 0;

  return (
    <div>
      <ToastContainer />
      <FilterRLModal
        show={show}
        onHide={() => setShow(false)}
        onApply={terapkanFilter}
        judul="RL 3.17 Farmasi Pengadaan Obat"
        user={user}
        w={wilayah}
        rumahSakitSendiri={rumahSakit}
        maksPilih={MAKS_PILIH_RS}
        periodeTahunan
        tahunAwal={filterAktif ? filterAktif.tahun : TAHUN_AWAL}
      />
      <div className="row">
        <div className="col-md-12">
          <div style={{ marginBottom: "10px" }}>
            {bisaInputData(user) && (
              <Link
                className="btn"
                to={`/rl317/tambah/`}
                style={{
                  marginRight: "5px",
                  fontSize: "18px",
                  backgroundColor: "#779D9E",
                  color: "#FFFFFF",
                }}
              >
                +
              </Link>
            )}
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
              disabled={!adaIsi}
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

          <div className={memuat ? style.memuat : undefined} aria-busy={memuat}>
            <Table
              className={style.rlTable}
              striped
              responsive
              style={{ width: "100%" }}
            >
              <thead>
                <tr>
                  <th style={{ width: "1.5%" }}>No Golongan Obat</th>
                  <th style={{ width: denganRS ? "5%" : "0.7%" }}>
                    {denganRS ? "Nama RS" : "Aksi"}
                  </th>
                  <th style={{ width: "7%" }}>Golongan Obat</th>
                  <th style={{ width: "4%" }}>JUMLAH ITEM OBAT</th>
                  <th style={{ width: "4%" }}>
                    JUMLAH ITEM OBAT YANG TERSEDIA DI RUMAH SAKIT
                  </th>
                </tr>
              </thead>
              <tbody>
                {filterAktif && !memuat && !adaIsi && (
                  <tr>
                    <td colSpan={5} className={style.kosong}>
                      Belum ada data untuk filter ini
                    </td>
                  </tr>
                )}

                {dataRL.map((value, index) => {
                  const rsAwal =
                    denganRS && index > 0 && dataRL[index - 1].rs_id !== value.rs_id;
                  return (
                    <tr key={value.id} className={rsAwal ? style["rs-awal"] : undefined}>
                      <td>
                        <input
                          type="text"
                          name="id"
                          className="form-control"
                          value={value.no_golongan_obat}
                          disabled={true}
                        />
                      </td>
                      {denganRS ? (
                        <td className={style["nama-rs"]}>
                          {value.nama_rs || "Rumah sakit"}
                          <small>{value.rs_id}</small>
                        </td>
                      ) : (
                        <td style={{ textAlign: "center", verticalAlign: "middle" }}>
                          {bisaInputData(user) && (
                            <div style={{ display: "flex" }}>
                              <button
                                className="btn btn-danger"
                                style={{
                                  margin: "0 5px 0 0",
                                  backgroundColor: "#FF6663",
                                  border: "1px solid #FF6663",
                                }}
                                type="button"
                                onClick={() => deleteConfirmation(value.id)}
                              >
                                Hapus
                              </button>
                              {value.no_golongan_obat === "0" ? (
                                ""
                              ) : (
                                <Link
                                  to={`/rl317/ubah/${value.id}`}
                                  className="btn btn-warning"
                                  style={{
                                    margin: "0 5px 0 0",
                                    backgroundColor: "#CFD35E",
                                    border: "1px solid #CFD35E",
                                    color: "#FFFFFF",
                                  }}
                                >
                                  Ubah
                                </Link>
                              )}
                            </div>
                          )}
                        </td>
                      )}
                      <td>
                        <center>{value.nama_golongan_obat}</center>
                      </td>
                      <td>
                        <center>{value.jumlah_item_obat}</center>
                      </td>
                      <td>
                        <center>{value.jumlah_item_obat_rs}</center>
                      </td>
                    </tr>
                  );
                })}

                {adaIsi && total && (
                  <tr>
                    <td colSpan={1}>
                      <center>99</center>
                    </td>
                    <td colSpan={2}>
                      <center>TOTAL</center>
                    </td>
                    <td>
                      <center>{total.jumlah_item_obat}</center>
                    </td>
                    <td>
                      <center>{total.jumlah_item_obat_rs}</center>
                    </td>
                  </tr>
                )}
              </tbody>
            </Table>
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
          {denganRS && adaIsi && total && pagination && pagination.totalRS > 1 && (
            <div className={style.info}>
              Baris <strong>TOTAL</strong> adalah jumlah seluruh{" "}
              {pagination.totalRS} RS berdata, bukan hanya halaman ini.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default RL317Manual;
