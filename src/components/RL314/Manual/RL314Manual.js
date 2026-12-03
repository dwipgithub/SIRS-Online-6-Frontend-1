import React, { useState, useEffect, useRef } from "react";
import axios from "axios";
import jwt_decode from "jwt-decode";
import { useNavigate, Link } from "react-router-dom";
import { CheckCircle, ExclamationCircle } from "react-bootstrap-icons";
import tbl from "../../Shared/RLViewTable.module.css";
import style from "./RL314Manual.module.css";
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

// Pilihan RS satu per satu dikirim lewat URL (rsId=A;B;..), jadi dibatasi.
// "Pilih semua" (semuaWilayah=1) tidak terkena batas ini.
const MAKS_PILIH_RS = 100;
// Jumlah RS per halaman tabel (pagination per RS di backend)
const RS_PER_HALAMAN = 10;

// Jenis kegiatan 16.1 s.d. 16.5 (id 16-20) dijumlahkan menjadi baris "16"
const ID_HOMECARE_AWAL = 16;
const ID_HOMECARE_AKHIR = 20;
const termasukHomecare = (id) =>
  Number(id) >= ID_HOMECARE_AWAL && Number(id) <= ID_HOMECARE_AKHIR;

// Periode bawaan: bulan lalu
const bulanLalu = () => {
  const d = new Date();
  d.setDate(1);
  d.setMonth(d.getMonth() - 1);
  return { bulan: d.getMonth() + 1, tahun: d.getFullYear() };
};

const pesanError = (error, cadangan) =>
  (error && error.response && error.response.data && error.response.data.message) ||
  cadangan;

// Ubah baris API menjadi baris tabel. Data per RS diberi baris gabungan
// "16 Kunjungan Rumah (Homecare)" tepat sebelum kegiatan 16.1 (bila jumlahnya > 0).
const susunBaris = (data) => {
  const hasil = [];
  let i = 0;
  while (i < data.length) {
    const rsId = data[i].rs_id;
    const grup = [];
    while (i < data.length && data[i].rs_id === rsId) {
      const v = data[i];
      const jenis = v.rl_tiga_titik_empat_belas_jenis_kegiatan || {};
      grup.push({
        id: v.id,
        rs_id: v.rs_id,
        nama_rs: v.nama_rs,
        jenisKegiatanRLTigaTitikEmpatBelasId: jenis.id,
        no: jenis.no,
        namaJenisKegiatan: jenis.nama,
        jumlah: v.jumlah,
      });
      i += 1;
    }
    const total16 = grup
      .filter((v) => termasukHomecare(v.jenisKegiatanRLTigaTitikEmpatBelasId))
      .reduce((acc, v) => acc + (parseInt(v.jumlah, 10) || 0), 0);
    const posisi = grup.findIndex((v) =>
      termasukHomecare(v.jenisKegiatanRLTigaTitikEmpatBelasId)
    );
    if (total16 > 0 && posisi >= 0) {
      grup.splice(posisi, 0, {
        id: null,
        kunci: `homecare-${rsId}`,
        rs_id: rsId,
        nama_rs: grup[0].nama_rs,
        jenisKegiatanRLTigaTitikEmpatBelasId: null,
        no: "16",
        namaJenisKegiatan: "Kunjungan Rumah (Homecare)",
        jumlah: total16,
      });
    }
    hasil.push(...grup);
  }
  return hasil;
};

const RL314Manual = () => {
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

  // periode = "YYYY-M-01" (parameter `tahun` lama di backend RL 3.14)
  const muatData = async (params, periode, page) => {
    const controller = mulaiPermintaan();
    try {
      const results = await axiosJWT.get("/apisirs6v2/rltigatitikempatbelas", {
        headers: { Authorization: `Bearer ${token}` },
        params: { ...params, tahun: periode, page, limit: RS_PER_HALAMAN },
        signal: controller.signal,
      });
      setDataRL(susunBaris(results.data.data || []));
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
    const filter = { params, periode, bulan, tahun, jumlahRS: rs.length };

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
      await axiosJWT.delete(
        `/apisirs6v2/rltigatitikempatbelas/${id}`,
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

  // Unduh data yang sedang tampil (halaman ini) ke Excel
  function handleDownloadExcel() {
    const header = denganRS
      ? ["No", "Kode RS", "Nama RS", "No Kegiatan", "Jenis Kegiatan", "Jumlah"]
      : ["No", "No Kegiatan", "Jenis Kegiatan", "Jumlah"];

    const body = dataRL.map((value, index) =>
      denganRS
        ? [index + 1, value.rs_id, value.nama_rs || "", value.no, value.namaJenisKegiatan, value.jumlah]
        : [index + 1, value.no, value.namaJenisKegiatan, value.jumlah],
    );

    downloadExcel({
      fileName: filterAktif
        ? `RL_3_14_${NAMA_BULAN[filterAktif.bulan - 1]}_${filterAktif.tahun}`
        : "RL_3_14",
      sheet: "react-export-table-to-excel",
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
  const awal = bulanLalu();

  return (
    <div>
      <ToastContainer />
      <FilterRLModal
        show={show}
        onHide={() => setShow(false)}
        onApply={terapkanFilter}
        judul="RL 3.14 Kegiatan Pelayanan Khusus"
        user={user}
        w={wilayah}
        rumahSakitSendiri={rumahSakit}
        maksPilih={MAKS_PILIH_RS}
        bulanAwal={filterAktif ? filterAktif.bulan : awal.bulan}
        tahunAwal={filterAktif ? filterAktif.tahun : awal.tahun}
      />
      <div className="row">
        <div className="col-md-12">
          <div style={{ marginBottom: "10px" }}>
            {bisaInputData(user) && (
              <Link
                className="btn"
                to={`/rl314/tambah/`}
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
      </div>
      <div className="row">
        <div className="col-md-12">
          <div
            className={`${tbl["table-container"]} ${memuat ? style.memuat : ""}`}
            aria-busy={memuat}
          >
            <table className={tbl.table}>
              <thead>
                <tr>
                  <th style={{ width: "8%" }}>Nomor Kegiatan</th>
                  <th style={{ width: denganRS ? "22%" : "13%" }}>
                    {denganRS ? "Nama RS" : "Aksi"}
                  </th>
                  <th style={{ width: denganRS ? "50%" : "59%" }}>Jenis Kegiatan</th>
                  <th>Jumlah</th>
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
                  const kelasBaris = [
                    value.no === "16" ? tbl["subgroup-row"] : "",
                    rsAwal ? style["rs-awal"] : "",
                  ]
                    .filter(Boolean)
                    .join(" ");
                  const selNamaRS = denganRS && (
                    <td className={style["nama-rs"]}>
                      {value.nama_rs || "Rumah sakit"}
                      <small>{value.rs_id}</small>
                    </td>
                  );

                  return value.no === "16" ? (
                    <tr className={kelasBaris} key={value.kunci}>
                      <td>{value.no}</td>
                      {selNamaRS}
                      <td colSpan={denganRS ? 1 : 2} className={tbl["text-left"]}>
                        {value.namaJenisKegiatan} <br /> (Hasil Penjumlahan dari
                        Nomor Kegiatan 16.1, 16.2, 16.3, 16.4, 16.5)
                      </td>
                      <td className={style.angka}>{value.jumlah}</td>
                    </tr>
                  ) : (
                    <tr key={value.id} className={kelasBaris || undefined}>
                      <td>{value.no}</td>
                      {denganRS ? (
                        selNamaRS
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
                                onClick={() => hapus(value.id)}
                              >
                                Hapus
                              </button>
                              {Number(value.no) !== 0 && (
                                <Link
                                  to={`/rl314/ubah/${value.id}`}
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
                      <td className={tbl["text-left"]}>
                        {value.namaJenisKegiatan}
                      </td>
                      <td className={style.angka}>{value.jumlah}</td>
                    </tr>
                  );
                })}
                {adaIsi && total && (
                  <tr className={tbl["total-row"]}>
                    <td></td>
                    <td></td>
                    <td>TOTAL</td>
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
  );
};

export default RL314Manual;
