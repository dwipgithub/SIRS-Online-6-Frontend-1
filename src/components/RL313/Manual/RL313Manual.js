import React, { useState, useEffect, useRef } from "react";
import axios from "axios";
import jwt_decode from "jwt-decode";
import { useNavigate, Link } from "react-router-dom";
import { CheckCircle, ExclamationCircle } from "react-bootstrap-icons";
import style from "./RL313Manual.module.css";
import { ToastContainer, toast } from "react-toastify";
import { confirmAlert } from "react-confirm-alert";
import "react-toastify/dist/ReactToastify.css";
import "react-confirm-alert/src/react-confirm-alert.css";
import Table from "react-bootstrap/Table";
import { DownloadTableExcel } from "react-export-table-to-excel";
import { useCSRFTokenContext } from "../../Context/CSRFTokenContext";
import FilterSummary from "../../Shared/FilterSummary";
import FilterRLModal from "../../Shared/FilterRLModal";
import useWilayahRS from "../../Shared/useWilayahRS";
import { bisaInputData, bisaPilihBanyakRS, isRS } from "../../../utils/peran";

// Batas dari backend (middleware/AksesRL.js)
// Pilihan RS satu per satu dikirim lewat URL (rsId=A;B;..), jadi dibatasi.
// "Pilih semua" (semuaWilayah=1) tidak terkena batas ini.
const MAKS_PILIH_RS = 100;
// Jumlah RS per halaman tabel
const RS_PER_HALAMAN = 10;
// RL 3.13 tahunan: periode awal filter = tahun lalu
const TAHUN_BAWAAN = new Date().getFullYear() - 1;

// Susun baris (sudah urut per RS lalu jenis tindakan dari backend) menjadi
// blok per RS -> kelompok tindakan -> detail, dengan subtotal per kelompok.
const susunPerRS = (rows) => {
  const blok = [];
  rows.forEach((r) => {
    let b = blok[blok.length - 1];
    if (!b || b.rs_id !== r.rs_id) {
      b = { rs_id: r.rs_id, nama_rs: r.nama_rs, groups: [], peta: {} };
      blok.push(b);
    }
    if (r.kelompok_id == null) return;
    let g = b.peta[r.kelompok_id];
    if (!g) {
      g = {
        groupNo: r.kelompok_id,
        groupNama: r.nama_kelompok_jenis_tindakan,
        details: [],
        subTotal: 0,
      };
      b.peta[r.kelompok_id] = g;
      b.groups.push(g);
    }
    g.details.push(r);
    g.subTotal += Number(r.jumlah) || 0;
  });
  return blok;
};

const pesanError = (error, cadangan) =>
  (error && error.response && error.response.data && error.response.data.message) ||
  cadangan;

const RL313Manual = () => {
  const [filterLabel, setFilterLabel] = useState([]);
  const [rumahSakit, setRumahSakit] = useState(null); // profil RS sendiri (peran RS)
  // { params, tahun, jumlahRS } — params: {rsId} atau {semuaWilayah,...}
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
  const tableRef = useRef(null);
  const [namafile, setNamaFile] = useState("");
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

  const muatData = async (filter, page) => {
    const controller = mulaiPermintaan();
    try {
      const results = await axiosJWT.get("/apisirs6v2/rltigatitiktigabelas", {
        headers: { Authorization: `Bearer ${token}` },
        params: {
          ...filter.params,
          periode: String(filter.tahun),
          page,
          limit: RS_PER_HALAMAN,
        },
        signal: controller.signal,
      });
      const pag = results.data.pagination || null;
      setDataRL(results.data.data || []);
      setTotal(results.data.total || null);
      setPagination(pag);
      setNamaFile(
        `RL313_${filter.tahun}` +
          (pag && pag.totalHalaman > 1 ? `_hal${pag.page}` : ""),
      );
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
    const params = semuaWilayah || { rsId: rs.map((r) => r.id).join(";") };
    const filter = { params, tahun, jumlahRS: rs.length };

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
      { label: "Periode", value: String(tahun) },
    ]);
    setShow(false);
    muatData(filter, 1);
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
        `/apisirs6v2/rltigatitiktigabelas/${id}`,
        customConfig,
      );
      toast("Data Berhasil Dihapus", {
        position: toast.POSITION.TOP_RIGHT,
      });
      // muat ulang agar total & pagination ikut diperbarui
      muatData(filterAktif, (pagination && pagination.page) || 1);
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
  const halaman = pagination ? pagination.page : 1;
  const totalHalaman = pagination ? pagination.totalHalaman : 0;
  const nomorAwalRS = (halaman - 1) * RS_PER_HALAMAN;
  const adaIsi = dataRL.length > 0;
  const blokRS = susunPerRS(dataRL);

  return (
    // Isi tab SIRS; wadah halaman, judul & animasi ada di ../RL313.js
    <div>
      <ToastContainer />
      <FilterRLModal
        show={show}
        onHide={() => setShow(false)}
        onApply={terapkanFilter}
        judul="RL 3.13 Rehabilitasi Medik"
        user={user}
        w={wilayah}
        rumahSakitSendiri={rumahSakit}
        maksPilih={MAKS_PILIH_RS}
        periodeTahunan
        tahunAwal={filterAktif ? filterAktif.tahun : TAHUN_BAWAAN}
      />
      <div className="row">
        <div className="col-md-12">
          <div style={{ marginBottom: "10px" }}>
            {bisaInputData(user) && (
              <Link
                className="btn"
                to={`/rl313/tambah/`}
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

            {/* Mengunduh tabel yang sedang tampil (halaman RS aktif) */}
            <DownloadTableExcel
              filename={namafile}
              sheet="data RL 313"
              currentTableRef={tableRef.current}
            >
              <button
                className="btn"
                style={{
                  fontSize: "18px",
                  marginLeft: "5px",
                  backgroundColor: "#779D9E",
                  color: "#FFFFFF",
                }}
                disabled={!adaIsi}
              >
                Download
              </button>
            </DownloadTableExcel>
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

          <div
            className={memuat ? style.memuat : undefined}
            aria-busy={memuat}
          >
            <Table
              className={style.rlTable}
              striped
              responsive
              style={{ width: "100%" }}
              ref={tableRef}
            >
              <thead>
                <tr>
                  <th style={{ width: "5%" }}>No.</th>
                  <th style={{ width: denganRS ? "22%" : "10%" }}>
                    {denganRS ? "Nama RS" : "Aksi"}
                  </th>
                  <th style={{ width: denganRS ? "43%" : "50%" }}>Jenis Tindakan</th>
                  <th style={{ width: "35%" }}>Jumlah</th>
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

                {blokRS.map((blok, iBlok) =>
                  blok.groups.map((group, iGroup) => (
                    <React.Fragment key={`${blok.rs_id}-${group.groupNo}`}>
                      <tr
                        className={`table-primary ${
                          denganRS && iBlok > 0 && iGroup === 0 ? style["rs-awal"] : ""
                        }`}
                      >
                        <td style={{ textAlign: "center", verticalAlign: "middle" }}>
                          {group.groupNo === 8 ? "-" : <strong>{group.groupNo}</strong>}
                        </td>
                        {denganRS ? (
                          <td className={style["nama-rs"]}>
                            {blok.nama_rs || "Rumah sakit"}
                            <small>{blok.rs_id}</small>
                          </td>
                        ) : (
                          <td></td>
                        )}
                        <td style={{ textAlign: "left", verticalAlign: "middle" }}>
                          <strong>{group.groupNama}</strong>
                        </td>
                        <td style={{ textAlign: "center", verticalAlign: "middle" }}>
                          <strong>{group.subTotal}</strong>
                        </td>
                      </tr>
                      {group.details.map((value2) => (
                        <tr key={value2.id}>
                          <td style={{ textAlign: "center", verticalAlign: "middle" }}>
                            {value2.jenis_tindakan_no}
                          </td>
                          {denganRS ? (
                            <td className={style["nama-rs"]}>
                              {value2.nama_rs || "Rumah sakit"}
                              <small>{value2.rs_id}</small>
                            </td>
                          ) : (
                            <td style={{ textAlign: "center", verticalAlign: "middle" }}>
                              {bisaInputData(user) && (
                                <div style={{ display: "flex", justifyContent: "center" }}>
                                  <button
                                    className="btn btn-danger"
                                    style={{
                                      margin: "0 5px 0 0",
                                      backgroundColor: "#FF6663",
                                      border: "1px solid #FF6663",
                                    }}
                                    type="button"
                                    onClick={() => deleteConfirmation(value2.id)}
                                  >
                                    Hapus
                                  </button>
                                  {Number(value2.jenis_tindakan_no) !== 88 && (
                                    <Link
                                      to={`/rl313/edit/${value2.id}`}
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
                          <td style={{ textAlign: "left" }}>
                            &emsp;
                            {value2.nama_jenis_tindakan}
                          </td>
                          <td style={{ textAlign: "center", verticalAlign: "middle" }}>
                            {value2.jumlah}
                          </td>
                        </tr>
                      ))}
                    </React.Fragment>
                  )),
                )}

                {adaIsi && total && (
                  <tr>
                    <td style={{ textAlign: "center", verticalAlign: "middle" }}>
                      <h6>99</h6>
                    </td>
                    <td></td>
                    <td style={{ textAlign: "center", verticalAlign: "middle" }}>
                      <h6>TOTAL</h6>
                    </td>
                    <td style={{ textAlign: "center", verticalAlign: "middle" }}>
                      {total.jumlah}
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
                  onClick={() => muatData(filterAktif, halaman - 1)}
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
                  onClick={() => muatData(filterAktif, halaman + 1)}
                >
                  Berikutnya ›
                </button>
              </div>
            </nav>
          )}
          {denganRS && adaIsi && total && pagination.totalRS > 1 && (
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

export default RL313Manual;
