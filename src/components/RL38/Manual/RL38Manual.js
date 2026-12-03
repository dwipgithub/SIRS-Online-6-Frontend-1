import React, { useState, useEffect, useRef } from "react";
import axios from "axios";
import jwt_decode from "jwt-decode";
import { useNavigate, Link } from "react-router-dom";
import { CheckCircle, ExclamationCircle } from "react-bootstrap-icons";
import style from "./RL38Manual.module.css";
import { ToastContainer, toast } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import { confirmAlert } from "react-confirm-alert";
import "react-confirm-alert/src/react-confirm-alert.css";
import { DownloadTableExcel } from "react-export-table-to-excel";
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
// Jumlah kolom tabel: No., Aksi/Nama RS, Jenis Pemeriksaan, 4 kolom angka
const JUMLAH_KOLOM_TABEL = 7;

// RL 3.8 bulanan: default periode = bulan lalu
const periodeBawaan = () => {
  const d = new Date();
  d.setDate(1);
  d.setMonth(d.getMonth() - 1);
  return { bulan: d.getMonth() + 1, tahun: d.getFullYear() };
};

const pesanError = (error, cadangan) =>
  (error && error.response && error.response.data && error.response.data.message) ||
  cadangan;

// Susun baris detail satu RS menjadi grup -> sub grup -> pemeriksaan
// (sama dengan pengelompokan sebelumnya)
const susunPerGrup = (baris) => {
  const rlTemplate = baris.map((value) => {
    const pemeriksaan = value.rl_tiga_titik_delapan_pemeriksaan || {};
    const sub = pemeriksaan.rl_tiga_titik_delapan_group_pemeriksaan || {};
    const header = sub.rl_tiga_titik_delapan_group_pemeriksaan_header || {};
    return {
      id: value.id,
      groupId: header.no,
      groupNama: header.nama,
      subGroupId: sub.id,
      subGroupNo: sub.no,
      subGroupNama: sub.nama,
      jenisKegiatanId: pemeriksaan.id,
      jenisKegiatanNo: pemeriksaan.no,
      jenisKegiatanNama: pemeriksaan.nama,
      jumlahLaki: value.jumlahLaki,
      jumlahPerempuan: value.jumlahPerempuan,
      rataLaki: value.rataLaki,
      rataPerempuan: value.rataPerempuan,
    };
  });

  const subGroups = [];
  const petaSub = {};
  rlTemplate.forEach((value) => {
    if (!petaSub[value.subGroupId]) {
      petaSub[value.subGroupId] = {
        groupId: value.groupId,
        groupNama: value.groupNama,
        subGroupId: value.subGroupId,
        subGroupNo: value.subGroupNo,
        subGroupNama: value.subGroupNama,
        subGroupJumlahLaki: 0,
        subGroupJumlahPerempuan: 0,
        kegiatan: [],
      };
      subGroups.push(petaSub[value.subGroupId]);
    }
    const s = petaSub[value.subGroupId];
    s.subGroupJumlahLaki += Number(value.jumlahLaki) || 0;
    s.subGroupJumlahPerempuan += Number(value.jumlahPerempuan) || 0;
    s.kegiatan.push(value);
  });

  const groups = [];
  const petaGrup = {};
  subGroups.forEach((value) => {
    if (!petaGrup[value.groupId]) {
      petaGrup[value.groupId] = {
        groupId: value.groupId,
        groupNama: value.groupNama,
        groupJumlahLaki: 0,
        groupJumlahPerempuan: 0,
        details: [],
      };
      groups.push(petaGrup[value.groupId]);
    }
    const g = petaGrup[value.groupId];
    g.groupJumlahLaki += value.subGroupJumlahLaki;
    g.groupJumlahPerempuan += value.subGroupJumlahPerempuan;
    g.details.push(value);
  });
  return groups;
};

// Baris dari backend sudah terurut per RS -> [{ rsId, namaRS, grup }]
const susunPerRS = (rows) => {
  const daftar = [];
  rows.forEach((row) => {
    const rsId = String(row.rs_id);
    let rs = daftar[daftar.length - 1];
    if (!rs || rs.rsId !== rsId) {
      rs = { rsId, namaRS: row.nama_rs, baris: [] };
      daftar.push(rs);
    }
    rs.baris.push(row);
  });
  return daftar.map((rs) => ({ ...rs, grup: susunPerGrup(rs.baris) }));
};

const RL38Manual = () => {
  const [filterLabel, setFilterLabel] = useState([]);
  const [rumahSakit, setRumahSakit] = useState(null); // profil RS sendiri (peran RS)
  // { params, periode, bulan, tahun, jumlahRS } — params: {rsId} atau {semuaWilayah,...}
  const [filterAktif, setFilterAktif] = useState(null);
  const [dataRS, setDataRS] = useState([]); // [{ rsId, namaRS, grup }]
  const [pagination, setPagination] = useState(null);
  const [memuat, setMemuat] = useState(false);

  const [token, setToken] = useState("");
  const [expire, setExpire] = useState("");
  const [show, setShow] = useState(false);
  const [user, setUser] = useState({});
  const [namafile, setNamaFile] = useState("rl38");
  const navigate = useNavigate();
  const { CSRFToken } = useCSRFTokenContext();
  const tableRef = useRef(null);
  const permintaanAktif = useRef(null);
  const bawaan = useRef(periodeBawaan()).current;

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
      const results = await axiosJWT.get("/apisirs6v2/rltigatitikdelapan", {
        headers: { Authorization: `Bearer ${token}` },
        params: { ...params, periode, page, limit: RS_PER_HALAMAN },
        signal: controller.signal,
      });
      setDataRS(susunPerRS(results.data.data || []));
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
    // format periode lama "YYYY-MM" tetap dipakai
    const periode = `${tahun}-${String(bulan).padStart(2, "0")}`;
    const params = semuaWilayah || { rsId: rs.map((r) => r.id).join(";") };
    const filter = { params, periode, bulan, tahun, jumlahRS: rs.length };

    setFilterAktif(filter);
    setDataRS([]);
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
    setNamaFile(
      `rl38_${rs.length === 1 ? rs[0].id : `${rs.length}RS`}_${periode}-01`,
    );
    setShow(false);
    muatData(params, periode, 1);
  };

  const deleteRL38 = async (id) => {
    const customConfig = {
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
        "XSRF-TOKEN": CSRFToken,
      },
    };
    try {
      await axiosJWT.delete(`/apisirs6v2/rltigatitikdelapan/${id}`, customConfig);
      toast("Data Berhasil Dihapus", {
        position: toast.POSITION.TOP_RIGHT,
      });
      // muat ulang halaman yang sama agar pagination ikut diperbarui
      muatData(filterAktif.params, filterAktif.periode, (pagination && pagination.page) || 1);
    } catch (error) {
      console.log(error);
      toast("Data Gagal Dihapus", {
        position: toast.POSITION.TOP_RIGHT,
      });
    }
  };

  const confirmationDelete = (id) => {
    confirmAlert({
      title: "Konfirmasi Penghapusan",
      message: "Apakah Anda Yakin ?",
      buttons: [
        {
          label: "Ya",
          onClick: () => {
            deleteRL38(id);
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
  const halaman = pagination ? pagination.page : 1;
  const totalHalaman = pagination ? pagination.totalHalaman : 0;
  const nomorAwalRS = (halaman - 1) * RS_PER_HALAMAN;
  const adaIsi = dataRS.length > 0;

  // Sel kolom ke-2 untuk baris grup/sub grup: Nama RS (multi-RS) atau kosong
  const selRS = (rs) =>
    denganRS ? (
      <td className={`${style["text-left"]} ${style["nama-rs"]}`}>
        {rs.namaRS || "Rumah sakit"}
        <small>{rs.rsId}</small>
      </td>
    ) : (
      <td></td>
    );

  return (
    <div>
      <ToastContainer />
      <FilterRLModal
        show={show}
        onHide={() => setShow(false)}
        onApply={terapkanFilter}
        judul="RL 3.8 Laboratorium"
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
                to={`/rl38/tambah/`}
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
              sheet="data RL 38"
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
            className={`${style["table-container"]} ${memuat ? style.memuat : ""}`}
            aria-busy={memuat}
          >
            <table className={style["table"]} ref={tableRef}>
              <thead className={style["thead"]}>
                <tr className="main-header-row">
                  <th rowSpan={2} style={{ width: "5%" }}>
                    No.
                  </th>
                  <th rowSpan={2} style={{ width: denganRS ? "18%" : "13%" }}>
                    {denganRS ? "Nama RS" : "Aksi"}
                  </th>
                  <th rowSpan={2} style={{ width: "30%" }}>
                    Jenis Pemeriksaan
                  </th>
                  <th colSpan={2}>Jumlah Pemeriksaan</th>
                  <th colSpan={2}>Rata-Rata Pemeriksaan</th>
                </tr>
                <tr className={style["subheader-row"]}>
                  <th>Laki-Laki</th>
                  <th>Perempuan</th>
                  <th>Laki-Laki</th>
                  <th>Perempuan</th>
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
                {dataRS.map((rs, iRS) => (
                  <React.Fragment key={rs.rsId}>
                    {rs.grup.map((value, index) => (
                      <React.Fragment key={index}>
                        <tr
                          className={`${style["group-row"]} ${
                            denganRS && iRS > 0 && index === 0 ? style["rs-awal"] : ""
                          }`}
                        >
                          <td>{value.groupId}</td>
                          {selRS(rs)}
                          <td className={style["text-left"]}>{value.groupNama}</td>
                          <td>{value.groupJumlahLaki}</td>
                          <td>{value.groupJumlahPerempuan}</td>
                          <td></td>
                          <td></td>
                        </tr>
                        {value.details.map((value2, index2) => (
                          <React.Fragment key={index2}>
                            <tr className={style["subgroup-row"]}>
                              <td>{value2.subGroupNo}</td>
                              {selRS(rs)}
                              <td className={style["text-left"]}>
                                {value2.subGroupNama}
                              </td>
                              <td>{value2.subGroupJumlahLaki}</td>
                              <td>{value2.subGroupJumlahPerempuan}</td>
                              <td></td>
                              <td></td>
                            </tr>
                            {value2.kegiatan.map((value3) => (
                              <tr key={value3.id}>
                                <td>{value3.jenisKegiatanNo}</td>
                                {denganRS ? (
                                  selRS(rs)
                                ) : (
                                  <td>
                                    {bisaInputData(user) && (
                                      <div className={style["aksi"]}>
                                        <button
                                          className="btn btn-danger"
                                          style={{
                                            backgroundColor: "#FF6663",
                                            border: "1px solid #FF6663",
                                          }}
                                          type="button"
                                          onClick={() => confirmationDelete(value3.id)}
                                        >
                                          Hapus
                                        </button>
                                        <Link
                                          to={`/rl38/ubah/${value3.id}`}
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
                                <td className={style["text-left"]}>
                                  &emsp;{value3.jenisKegiatanNama}
                                </td>
                                <td>{value3.jumlahLaki}</td>
                                <td>{value3.jumlahPerempuan}</td>
                                <td>{value3.rataLaki}</td>
                                <td>{value3.rataPerempuan}</td>
                              </tr>
                            ))}
                          </React.Fragment>
                        ))}
                      </React.Fragment>
                    ))}
                  </React.Fragment>
                ))}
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
          {denganRS && totalHalaman > 1 && (
            <div className={style.info}>
              Tombol <strong>Download</strong> mengunduh RS pada halaman yang sedang tampil.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default RL38Manual;
