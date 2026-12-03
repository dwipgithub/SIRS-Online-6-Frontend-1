import React, { useState, useEffect, useRef } from "react";
import axios from "axios";
import jwt_decode from "jwt-decode";
import { useNavigate, Link } from "react-router-dom";
import { CheckCircle, ExclamationCircle } from "react-bootstrap-icons";
import style from "./RL310Manual.module.css";
import { ToastContainer, toast } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import { confirmAlert } from "react-confirm-alert";
import "react-confirm-alert/src/react-confirm-alert.css";
import { downloadExcel } from "react-export-table-to-excel";
import { useCSRFTokenContext } from "../../Context/CSRFTokenContext";
import FilterSummary from "../../Shared/FilterSummary";
import FilterRLModal, { NAMA_BULAN } from "../../Shared/FilterRLModal";
import useWilayahRS from "../../Shared/useWilayahRS";
import { bisaInputData, bisaPilihBanyakRS, isRS } from "../../../utils/peran";

// Batas dari backend (middleware/AksesRL.js)
// Pilihan RS satu per satu dikirim lewat URL (rsId=A;B;..), jadi dibatasi.
// "Pilih semua" (semuaWilayah=1) tidak terkena batas ini.
const MAKS_PILIH_RS = 100;
// Jumlah RS per halaman tabel
const RS_PER_HALAMAN = 10;

// RL 3.10 bulanan: periode awal filter = bulan lalu
const periodeBawaan = () => {
  const d = new Date();
  d.setDate(1);
  d.setMonth(d.getMonth() - 1);
  return { bulan: d.getMonth() + 1, tahun: d.getFullYear() };
};

// Kolom angka sesuai urutan di tabel (setelah No, Aksi/Nama RS, Jenis Spesialisasi)
const KOLOM = [
  { judul: "Rujukan Masuk Diterima Dari Puskesmas", kunci: "rm_diterima_puskesmas" },
  { judul: "Rujukan Masuk Diterima Dari RS Lain", kunci: "rm_diterima_rs" },
  { judul: "Rujukan Masuk Diterima Dari Faskes Lain", kunci: "rm_diterima_faskes_lain" },
  { judul: "Total Rujukan Masuk Diterima", kunci: "rm_diterima_total_rm" },
  { judul: "Rujukan Masuk Dikembalikan Ke Puskesmas", kunci: "rm_dikembalikan_puskesmas" },
  { judul: "Rujukan Masuk Dikembalikan Ke RS Asal", kunci: "rm_dikembalikan_rs" },
  { judul: "Rujukan Masuk Dikembalikan Ke Faskes Lain", kunci: "rm_dikembalikan_faskes_lain" },
  { judul: "Total Rujukan Masuk Dikembalikan", kunci: "rm_dikembalikan_total_rm" },
  { judul: "Dirujuk Keluar Pasien Rujukan", kunci: "keluar_pasien_rujukan" },
  { judul: "Dirujuk Keluar Pasien Datang Sendiri", kunci: "keluar_pasien_datang_sendiri" },
  { judul: "Total Dirujuk Keluar", kunci: "keluar_total_keluar" },
  { judul: "Diterima Kembali", kunci: "keluar_diterima_kembali" },
];

const JUMLAH_KOLOM_TABEL = 3 + KOLOM.length;

const pesanError = (error, cadangan) =>
  (error && error.response && error.response.data && error.response.data.message) ||
  cadangan;

const RL310Manual = () => {
  const [filterLabel, setFilterLabel] = useState([]);
  const [rumahSakit, setRumahSakit] = useState(null); // profil RS sendiri (peran RS)
  // { params, tahun, bulan, jumlahRS } — params: {rsId} atau {semuaWilayah,...}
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
  const [bawaan] = useState(periodeBawaan);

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
      const results = await axiosJWT.get("/apisirs6v2/rltigatitiksepuluh", {
        headers: { Authorization: `Bearer ${token}` },
        params: {
          ...filter.params,
          tahun: filter.tahun,
          bulan: filter.bulan,
          page,
          limit: RS_PER_HALAMAN,
        },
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
    const params = semuaWilayah || { rsId: rs.map((r) => r.id).join(";") };
    const filter = { params, tahun, bulan, jumlahRS: rs.length };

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
      { label: "Periode", value: `${NAMA_BULAN[bulan - 1]} ${tahun}` },
    ]);
    setShow(false);
    muatData(filter, 1);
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
      await axiosJWT.delete(
        `/apisirs6v2/rltigatitiksepuluh/${id}`,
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

  const hapus = (id) => {
    confirmAlert({
      title: "Konfirmasi Penghapusan",
      message: "Apakah Anda Yakin ?",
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

  // Unduh data yang sedang tampil (halaman RS aktif) + baris total
  const handleDownloadExcel = () => {
    if (!filterAktif || dataRL.length === 0) {
      toast("Belum ada data untuk diunduh", { position: toast.POSITION.TOP_RIGHT });
      return;
    }
    const header = [
      "No",
      ...(denganRS ? ["Kode RS", "Nama RS"] : []),
      "No Spesialisasi",
      "Jenis Spesialisasi",
      ...KOLOM.map((k) => k.judul),
    ];

    const body = dataRL.map((value, index) => [
      index + 1,
      ...(denganRS ? [value.rs_id, value.nama_rs || ""] : []),
      value.jenis_spesialis_no,
      value.jenis_spesialis_nama,
      ...KOLOM.map((k) => value[k.kunci]),
    ]);
    if (total) {
      body.push([
        "",
        ...(denganRS ? ["", ""] : []),
        "",
        "Total",
        ...KOLOM.map((k) => total[k.kunci]),
      ]);
    }

    const halamanKe =
      pagination && pagination.totalHalaman > 1 ? `_hal${pagination.page}` : "";
    downloadExcel({
      fileName: `RL_3_10_${filterAktif.tahun}-${filterAktif.bulan}${halamanKe}`,
      sheet: "RL 3.10",
      tablePayload: {
        header,
        body: body,
      },
    });
  };

  const halaman = pagination ? pagination.page : 1;
  const totalHalaman = pagination ? pagination.totalHalaman : 0;
  const nomorAwalRS = (halaman - 1) * RS_PER_HALAMAN;

  const selKiri = (n) => `${style["sticky-column"]} ${style[`sticky-${n}`]}`;

  const barisAngka = (sumber) =>
    KOLOM.map((k) => (
      <td key={k.kunci} className={style.angka}>
        {sumber[k.kunci]}
      </td>
    ));

  const adaIsi = dataRL.length > 0;

  return (
    // Isi tab SIRS; wadah halaman, judul & animasi ada di ../RL310.js
    <div>
      <ToastContainer />
      <FilterRLModal
        show={show}
        onHide={() => setShow(false)}
        onApply={terapkanFilter}
        judul="RL 3.10 Rujukan"
        user={user}
        w={wilayah}
        rumahSakitSendiri={rumahSakit}
        maksPilih={MAKS_PILIH_RS}
        bulanAwal={filterAktif ? filterAktif.bulan : bawaan.bulan}
        tahunAwal={filterAktif ? filterAktif.tahun : bawaan.tahun}
      />

      <div className="row">
        <div className="col-md-12">
          <div style={{ marginBottom: "10px" }}>
            {bisaInputData(user) && (
              <Link
                className="btn"
                to={`/rl310/tambah/`}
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

          <div className="mt-3">
            <div
              className={`${style["table-container"]} ${memuat ? style.memuat : ""}`}
              aria-busy={memuat}
            >
              <table className={`${style.table} ${denganRS ? style.denganRS : ""}`}>
                <thead className={style.thead}>
                  <tr className="">
                    <th
                      className={`${style["sticky-header"]} ${style["sticky-1"]}`}
                      style={{ width: "4%" }}
                      rowSpan={3}
                    >
                      No Spesialisasi
                    </th>
                    <th
                      className={`${style["sticky-header"]} ${style["sticky-2"]}`}
                      style={{ width: denganRS ? "12%" : "8%" }}
                      rowSpan={3}
                    >
                      {denganRS ? "Nama RS" : "Aksi"}
                    </th>
                    <th
                      className={`${style["sticky-header"]} ${style["sticky-3"]}`}
                      style={{ width: "20%" }}
                      rowSpan={3}
                    >
                      Jenis Spesialisasi
                    </th>
                    <th colSpan={8}>Rujukan Masuk</th>
                    <th colSpan={4} rowSpan={2}>
                      Dirujuk Keluar
                    </th>
                  </tr>
                  <tr className={style["subheader-row"]}>
                    <th colSpan={4}>Diterima Dari</th>
                    <th colSpan={4}>Dikembalikan Ke</th>
                  </tr>
                  <tr className={style["subheader-row-2"]}>
                    <th>Puskesmas</th>
                    <th>RS Lain</th>
                    <th>Faskes Lain</th>
                    <th>Total Rujukan Masuk</th>
                    <th>Puskesmas</th>
                    <th>RS Asal</th>
                    <th>Faskes Lain</th>
                    <th>Total Rujukan Masuk Dikembalikan</th>
                    <th>Pasien Rujukan</th>
                    <th>Pasien Datang Sendiri</th>
                    <th>Total Dirujuk Keluar</th>
                    <th>Diterima Kembali</th>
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
                        <td className={`${selKiri(1)} ${style.tengah}`}>
                          {value.jenis_spesialis_no}
                        </td>
                        {denganRS ? (
                          <td className={`${selKiri(2)} ${style["nama-rs"]}`}>
                            {value.nama_rs || "Rumah sakit"}
                            <small>{value.rs_id}</small>
                          </td>
                        ) : (
                          <td className={`${selKiri(2)} ${style.tengah}`}>
                            {bisaInputData(user) && (
                              <div className={style.aksi}>
                                <button
                                  className="btn btn-danger"
                                  style={{
                                    backgroundColor: "#FF6663",
                                    border: "1px solid #FF6663",
                                  }}
                                  type="button"
                                  onClick={() => hapus(value.id)}
                                >
                                  Hapus
                                </button>
                                <Link
                                  to={`/rl310/ubah/${value.id}`}
                                  className="btn btn-warning"
                                  style={{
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
                        <td className={selKiri(3)}>{value.jenis_spesialis_nama}</td>
                        {barisAngka(value)}
                      </tr>
                    );
                  })}

                  {adaIsi && total && (
                    <tr className={style["total-row"]}>
                      <td className={selKiri(1)}></td>
                      <td className={selKiri(2)}></td>
                      <td className={selKiri(3)}>Total</td>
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
                Baris <strong>Total</strong> adalah jumlah seluruh{" "}
                {pagination.totalRS} RS berdata, bukan hanya halaman ini.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default RL310Manual;
