// Tab SIRS (input manual) RL34. Dipanggil dari ../RL34.js
// Pola filter & tampilan multi-RS sama dengan ../../RL32/Manual/RL32Manual.js.
import React, { useState, useEffect, useRef } from "react";
import axios from "axios";
import jwt_decode from "jwt-decode";
import { useNavigate, Link } from "react-router-dom";
import { CheckCircle, ExclamationCircle } from "react-bootstrap-icons";
import style from "./RL34Manual.module.css";
import { confirmAlert } from "react-confirm-alert";
import { ToastContainer, toast } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import "react-confirm-alert/src/react-confirm-alert.css";
import { downloadExcel } from "react-export-table-to-excel";
import { useCSRFTokenContext } from "../../Context/CSRFTokenContext";
import FilterSummary from "../../Shared/FilterSummary";
import FilterRLModal, { NAMA_BULAN } from "../../Shared/FilterRLModal";
import useWilayahRS from "../../Shared/useWilayahRS";
import { bisaInputData, bisaPilihBanyakRS, isRS } from "../../../utils/peran";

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

const pesanError = (error, cadangan) =>
  (error && error.response && error.response.data && error.response.data.message) ||
  cadangan;

const namaPengunjung = (value) =>
  (value.jenis_pengunjung_rl_tiga_titik_tempat || {}).nama || "";

export default function RL34Manual() {
  const [filterLabel, setFilterLabel] = useState([]);
  const [rumahSakit, setRumahSakit] = useState(null); // profil RS sendiri (peran RS)
  // { params, periode, bulan, tahun, jumlahRS } — params: {rsId} atau {semuaWilayah,...}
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
        const response = await axios.get("/apisirs6v2/token");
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

  // Parameter periode backend bernama `tahun` berisi tanggal awal bulan
  const muatData = async (params, periode, page) => {
    const controller = mulaiPermintaan();
    try {
      const results = await axiosJWT.get("/apisirs6v2/rltigatitikempat", {
        headers: { Authorization: `Bearer ${token}` },
        params: { ...params, tahun: periode, page, limit: RS_PER_HALAMAN },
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

  // Dari modal filter
  const terapkanFilter = ({ rs, semuaWilayah, namaWilayah, bulan, tahun }) => {
    const periode = `${tahun}-${bulan}-01`;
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
      { label: "Periode", value: `${tahun}-${bulan}` },
    ]);
    setShow(false);
    muatData(params, periode, 1);
  };

  const hapusData = async (id) => {
    const customConfig = {
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
        "XSRF-TOKEN": CSRFToken,
      },
    };
    try {
      await axiosJWT.delete(`/apisirs6v2/rltigatitikempat/${id}`, customConfig);
      toast("Data Berhasil Dihapus", {
        position: toast.POSITION.TOP_RIGHT,
      });
      // muat ulang agar total & pagination ikut diperbarui
      muatData(filterAktif.params, filterAktif.periode, (pagination && pagination.page) || 1);
    } catch (error) {
      console.log(error);
      toast("Data Gagal Disimpan", {
        position: toast.POSITION.TOP_RIGHT,
      });
    }
  };

  const hapus = (id) => {
    confirmAlert({
      title: "Konfirmasi Penghapusan",
      message: "Apakah Anda Yakin? ",
      buttons: [
        {
          label: "Ya",
          onClick: () => {
            hapusData(id);
          },
        },
        {
          label: "Tidak",
        },
      ],
    });
  };

  // Peran selain RS melihat banyak RS: kolom ke-2 berisi Nama RS (bukan Aksi)
  const denganRS = bisaPilihBanyakRS(user);

  // Unduh data yang sedang tampil (halaman ini)
  function handleDownloadExcel() {
    if (!filterAktif) {
      toast("Terapkan filter terlebih dahulu", { position: toast.POSITION.TOP_RIGHT });
      return;
    }
    const header = [
      "No",
      ...(denganRS ? ["Kode RS", "Nama RS"] : []),
      "Jenis Kunjungan",
      "Jumlah",
    ];

    const body = dataRL.map((value, index) => [
      index + 1,
      ...(denganRS ? [value.rs_id || "", value.nama_rs || ""] : []),
      namaPengunjung(value),
      value.jumlah,
    ]);

    downloadExcel({
      fileName: `RL 3.4 Pengunjung - ${NAMA_BULAN[filterAktif.bulan - 1]} ${filterAktif.tahun}`,
      sheet: "RL34",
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
    // Isi tab SIRS; wadah halaman, judul & animasi ada di ../RL34.js
    <div>
      <ToastContainer />
      <FilterRLModal
        show={show}
        onHide={() => setShow(false)}
        onApply={terapkanFilter}
        judul="RL 3.4 Pengunjung"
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
            {bisaInputData(user) && (
              <Link
                className="btn"
                to={`/rl34/tambah/`}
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
              <table className={style.table}>
                <thead className={style.thead}>
                  <tr>
                    <th
                      className={style["sticky-header"]}
                      style={{ width: "60px" }}
                    >
                      No.
                    </th>
                    <th
                      className={style["sticky-header"]}
                      style={{ width: denganRS ? "30%" : "14%" }}
                    >
                      {denganRS ? "Nama RS" : "Aksi"}
                    </th>
                    <th
                      className={style["sticky-header"]}
                      style={{ width: denganRS ? "35%" : "40%" }}
                    >
                      Jenis Pengunjung
                    </th>
                    <th className={style["sticky-header"]}>Jumlah</th>
                  </tr>
                </thead>
                <tbody>
                  {filterAktif && !memuat && !adaIsi && (
                    <tr>
                      <td colSpan={4} className={style.kosong}>
                        Belum ada data untuk filter ini
                      </td>
                    </tr>
                  )}

                  {dataRL.map((value, index) => {
                    const rsAwal =
                      denganRS && index > 0 && dataRL[index - 1].rs_id !== value.rs_id;
                    return (
                      <tr key={value.id} className={rsAwal ? style["rs-awal"] : undefined}>
                        <td className={style.angka}>{index + 1}</td>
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
                                  onClick={() => hapus(value.id)}
                                >
                                  Hapus
                                </button>
                                <Link
                                  to={`/rl34/ubah/${value.id}`}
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
                              </div>
                            )}
                          </td>
                        )}
                        <td>{namaPengunjung(value)}</td>
                        <td className={style.angka}>{value.jumlah}</td>
                      </tr>
                    );
                  })}

                  {adaIsi && total && (
                    <tr className={style["total-row"]}>
                      <td></td>
                      <td></td>
                      <td style={{ verticalAlign: "middle" }}>TOTAL</td>
                      <td className={style.angka}>{total.jumlah}</td>
                    </tr>
                  )}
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
            {denganRS && adaIsi && total && pagination && pagination.totalRS > 1 && (
              <div className={style.info}>
                Baris <strong>TOTAL</strong> adalah jumlah seluruh{" "}
                {pagination.totalRS} RS berdata, bukan hanya halaman ini.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
