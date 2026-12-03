import React, { useState, useEffect, useRef } from "react";
import axios from "axios";
import jwt_decode from "jwt-decode";
import { useNavigate, Link } from "react-router-dom";
import { CheckCircle, ExclamationCircle } from "react-bootstrap-icons";
import tbl from "../../Shared/RLViewTable.module.css";
import style from "./RL316Manual.module.css";
import { confirmAlert } from "react-confirm-alert";
import { ToastContainer, toast } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import "react-confirm-alert/src/react-confirm-alert.css";
import { DownloadTableExcel } from "react-export-table-to-excel";
import { useCSRFTokenContext } from "../../Context/CSRFTokenContext";
import FilterSummary from "../../Shared/FilterSummary";
import FilterRLModal from "../../Shared/FilterRLModal";
import useWilayahRS from "../../Shared/useWilayahRS";
import { bisaInputData, bisaPilihBanyakRS, isRS } from "../../../utils/peran";

// Pilihan RS satu per satu dikirim lewat URL (rsId=A;B;..), jadi dibatasi.
// "Pilih semua" (semuaWilayah=1) tidak terkena batas ini.
const MAKS_PILIH_RS = 100;
// Jumlah RS per halaman tabel (pagination per RS di backend)
const RS_PER_HALAMAN = 10;

// Kolom angka sesuai urutan di tabel (setelah No., Aksi/Nama RS, Jenis Pelayanan)
const KOLOM = [
  "pelayanan_kb_paska_persalinan",
  "pelayanan_kb_paska_keguguran",
  "pelayanan_kb_interval",
  "pelayanan_kb_total",
  "komplikasi_kb",
  "kegagalan_kb",
  "efek_samping",
  "drop_out",
];
const JUMLAH_KOLOM_TABEL = 3 + KOLOM.length;

const pesanError = (error, cadangan) =>
  (error && error.response && error.response.data && error.response.data.message) ||
  cadangan;

const RL316Manual = () => {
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

  // Parameter periode RL 3.16 = tahun (mis. 2026)
  const muatData = async (params, tahun, page) => {
    const controller = mulaiPermintaan();
    try {
      const results = await axiosJWT.get("/apisirs6v2/rltigatitikenambelas", {
        headers: { Authorization: `Bearer ${token}` },
        params: { ...params, periode: String(tahun), page, limit: RS_PER_HALAMAN },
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

  // Dari modal filter (RL tahunan: bulan = null)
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
    muatData(params, tahun, 1);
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
        `/apisirs6v2/rltigatitikenambelas/${id}`,
        customConfig,
      );
      toast("Data Berhasil Dihapus", {
        position: toast.POSITION.TOP_RIGHT,
      });
      // muat ulang agar total & pagination ikut diperbarui
      muatData(filterAktif.params, filterAktif.tahun, (pagination && pagination.page) || 1);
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
  // Nama file unduhan: tabel yang sedang tampil (halaman ini)
  const namaFile = filterAktif
    ? `RL316_${
        !denganRS && rumahSakit ? rumahSakit.id : `hal${halaman}`
      }_${filterAktif.tahun}`
    : "RL316";

  const barisAngka = (sumber) =>
    KOLOM.map((k) => (
      <td key={k} className={style.angka}>
        {sumber[k]}
      </td>
    ));

  return (
    <div>
      <ToastContainer />
      <FilterRLModal
        show={show}
        onHide={() => setShow(false)}
        onApply={terapkanFilter}
        judul="RL 3.16 Keluarga Berencana"
        user={user}
        w={wilayah}
        rumahSakitSendiri={rumahSakit}
        maksPilih={MAKS_PILIH_RS}
        periodeTahunan
        tahunAwal={filterAktif ? filterAktif.tahun : new Date().getFullYear() - 1}
      />
      <div className="row">
        <div className="col-md-12">
          <div style={{ marginBottom: "10px" }}>
            {bisaInputData(user) && (
              <Link
                className="btn"
                to={`/rl316/tambah/`}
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

            <DownloadTableExcel
              filename={namaFile}
              sheet="data RL 316"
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
                {" "}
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
            className={`${tbl["table-container"]} ${memuat ? style.memuat : ""}`}
            aria-busy={memuat}
          >
            {/* minWidth: 12 kolom tidak muat di layar sempit; tabel digeser ke
                samping (seperti RL 3.2) alih-alih kolomnya terhimpit */}
            <table
              className={tbl.table}
              ref={tableRef}
              style={{ minWidth: "1200px" }}
            >
              {/* Lebar kolom ditentukan di sini (bukan di <th>): dengan
                  table-layout fixed, lebar hanya dibaca dari baris judul
                  pertama, padahal "Pelayanan KB" menggabungkan 4 kolom tanpa
                  lebar. Browser lalu menebak lebar sendiri sehingga kolom
                  tidak sejajar / teks terpotong. 8 kolom angka berbagi sisa.
                  Kolom ke-2: Aksi (160px) atau Nama RS (220px). */}
              <colgroup>
                <col style={{ width: "50px" }} />
                <col style={{ width: denganRS ? "220px" : "160px" }} />
                <col style={{ width: "240px" }} />
                {KOLOM.map((k) => (
                  <col key={k} />
                ))}
              </colgroup>
              <thead>
                <tr className="main-header-row">
                  <th rowSpan="2">No.</th>
                  <th rowSpan="2">{denganRS ? "Nama RS" : "Aksi"}</th>
                  <th rowSpan="2">Jenis Pelayanan Keluarga Berencana</th>
                  <th colSpan="4">Pelayanan KB</th>
                  <th rowSpan="2">Komplikasi KB</th>
                  <th rowSpan="2">Kegagalan KB</th>
                  <th rowSpan="2">Efek Samping</th>
                  <th rowSpan="2">Drop Out</th>
                </tr>
                <tr className={tbl["subheader-row"]}>
                  <th>Pasca Persalinan</th>
                  <th>Pasca Keguguran</th>
                  <th>Interval</th>
                  <th>Total</th>
                </tr>
              </thead>
              <tbody>
                {filterAktif && !memuat && !adaIsi && (
                  <tr>
                    <td colSpan={JUMLAH_KOLOM_TABEL} className={style.kosong}>
                      Belum ada data untuk filter ini
                    </td>
                  </tr>
                )}

                {dataRL.map((value, index) => {
                  const rsAwal =
                    denganRS && index > 0 && dataRL[index - 1].rs_id !== value.rs_id;
                  return (
                    <tr key={value.id} className={rsAwal ? style["rs-awal"] : undefined}>
                      <td>{index + 1}</td>
                      {denganRS ? (
                        <td className={style["nama-rs"]}>
                          {value.nama_rs || "Rumah sakit"}
                          <small>{value.rs_id}</small>
                        </td>
                      ) : (
                        <td>
                          {bisaInputData(user) && (
                            <div className={tbl["aksi"]}>
                              <button
                                className="btn btn-danger"
                                style={{
                                  backgroundColor: "#FF6663",
                                  border: "1px solid #FF6663",
                                }}
                                type="button"
                                onClick={() => deleteConfirmation(value.id)}
                              >
                                Hapus
                              </button>
                              {Number(value.id_metoda) !== 9 && (
                                <Link
                                  to={`/rl316/ubah/${value.id}`}
                                  className="btn btn-warning"
                                  style={{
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
                      <td className={tbl["text-left"]}>{value.nama}</td>
                      {barisAngka(value)}
                    </tr>
                  );
                })}

                {adaIsi && total && (
                  <tr className={tbl["total-row"]}>
                    <td></td>
                    <td></td>
                    <td>Total</td>
                    {barisAngka(total)}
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
                  onClick={() => muatData(filterAktif.params, filterAktif.tahun, halaman - 1)}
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
                  onClick={() => muatData(filterAktif.params, filterAktif.tahun, halaman + 1)}
                >
                  Berikutnya ›
                </button>
              </div>
            </nav>
          )}
          {denganRS && adaIsi && total && pagination && pagination.totalRS > 1 && (
            <div className={style.info}>
              Baris <strong>Total</strong> adalah jumlah seluruh{" "}
              {pagination.totalRS} RS berdata, bukan hanya halaman ini.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default RL316Manual;
