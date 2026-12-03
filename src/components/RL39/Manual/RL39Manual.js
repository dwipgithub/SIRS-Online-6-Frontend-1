import React, { useState, useEffect, useRef } from "react";
import axios from "axios";
import jwt_decode from "jwt-decode";
import { useNavigate, Link } from "react-router-dom";
import { CheckCircle, ExclamationCircle } from "react-bootstrap-icons";
import style from "./RL39Manual.module.css";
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

// Batas dari backend (middleware/AksesRL.js): RS yang dipilih satu per satu
// dikirim lewat URL (rsId=A;B;..). "Pilih semua" (semuaWilayah=1) tidak dibatasi.
const MAKS_PILIH_RS = 100;
// Jumlah RS per halaman tabel (pagination per RS di backend)
const RS_PER_HALAMAN = 10;

// Default periode filter: bulan lalu
const periodeBulanLalu = () => {
  const d = new Date();
  d.setDate(1);
  d.setMonth(d.getMonth() - 1);
  return { bulan: d.getMonth() + 1, tahun: d.getFullYear() };
};

const pesanError = (error, cadangan) =>
  (error && error.response && error.response.data && error.response.data.message) ||
  cadangan;

// Susun baris backend (sudah terurut per RS) menjadi blok per RS:
// [{ rsId, namaRS, grup: [{ groupId, groupNama, groupNomor, details, subTotal }], total }]
// Pengelompokan per jenis kegiatan sama dengan tampilan lama.
const susunPerRS = (rows) => {
  const blok = [];
  const indeks = new Map();
  rows.forEach((r) => {
    const rsId = String(r.rs_id);
    if (!indeks.has(rsId)) {
      indeks.set(rsId, blok.length);
      blok.push({ rsId, namaRS: r.nama_rs, baris: [] });
    }
    blok[indeks.get(rsId)].baris.push(r);
  });

  return blok.map(({ rsId, namaRS, baris }) => {
    const urut = [...baris].sort((a, b) => a.jenis_kegiatan_id - b.jenis_kegiatan_id);
    const grup = [];
    const peta = {};
    urut.forEach((v) => {
      if (v.group_jenis_kegiatan_id == null) return;
      if (!peta[v.group_jenis_kegiatan_id]) {
        peta[v.group_jenis_kegiatan_id] = {
          groupId: v.group_jenis_kegiatan_id,
          groupNama: v.nama_group_jenis_kegiatan,
          groupNomor: v.no_group_jenis_kegiatan,
          details: [],
          subTotal: 0,
        };
        grup.push(peta[v.group_jenis_kegiatan_id]);
      }
      peta[v.group_jenis_kegiatan_id].details.push(v);
      peta[v.group_jenis_kegiatan_id].subTotal += Number(v.jumlah) || 0;
    });
    const total = grup.reduce((s, g) => s + g.subTotal, 0);
    return { rsId, namaRS, grup, total };
  });
};

const RL39Manual = () => {
  const [filterLabel, setFilterLabel] = useState([]);
  const [rumahSakit, setRumahSakit] = useState(null); // profil RS sendiri (peran RS)
  // { params, periode, bulan, tahun, jumlahRS } — params: {rsId} atau {semuaWilayah,...}
  const [filterAktif, setFilterAktif] = useState(null);

  const [dataRL, setDataRL] = useState([]); // blok per RS (lihat susunPerRS)
  const [totalSemua, setTotalSemua] = useState(null); // total seluruh RS terpilih
  const [pagination, setPagination] = useState(null);

  const [memuat, setMemuat] = useState(false);
  const [token, setToken] = useState("");
  const [expire, setExpire] = useState("");
  const [show, setShow] = useState(false);
  const [user, setUser] = useState({});
  const [namafile, setNamaFile] = useState("");
  const tableRef = useRef(null);
  const navigate = useNavigate();
  const { CSRFToken } = useCSRFTokenContext();
  const permintaanAktif = useRef(null);
  const [periodeAwal] = useState(periodeBulanLalu);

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
      const results = await axiosJWT.get("/apisirs6v2/rltigatitiksembilan", {
        headers: { Authorization: `Bearer ${token}` },
        params: { ...params, periode, page, limit: RS_PER_HALAMAN },
        signal: controller.signal,
      });
      setDataRL(susunPerRS(results.data.data || []));
      setTotalSemua(results.data.total || null);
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
    const periode = `${tahun}-${bulan}`;
    const params = semuaWilayah || { rsId: rs.map((r) => r.id).join(";") };
    const filter = { params, periode, bulan, tahun, jumlahRS: rs.length };

    setFilterAktif(filter);
    setDataRL([]);
    setTotalSemua(null);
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
      "RL39_" + (rs.length === 1 ? rs[0].id : `${rs.length}RS`) + `_${tahun}-${bulan}-01`,
    );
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
      await axiosJWT.delete(`/apisirs6v2/rltigatitiksembilan/${id}`, customConfig);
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

  const selNamaRS = (blok) => (
    <td className={style["nama-rs"]}>
      {blok.namaRS || "Rumah sakit"}
      <small>{blok.rsId}</small>
    </td>
  );

  const selAksi = (detail) => (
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
            onClick={() => hapus(detail.id)}
          >
            Hapus
          </button>
          {detail.no_jenis_kegiatan === "0" ? (
            ""
          ) : (
            <Link
              to={`/rl39/ubah/${detail.id}`}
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
  );

  return (
    // Isi tab SIRS; wadah halaman & judul ada di ../RL39.js
    <div>
      <ToastContainer />
      <FilterRLModal
        show={show}
        onHide={() => setShow(false)}
        onApply={terapkanFilter}
        judul="RL 3.9 Radiologi"
        user={user}
        w={wilayah}
        rumahSakitSendiri={rumahSakit}
        maksPilih={MAKS_PILIH_RS}
        bulanAwal={filterAktif ? filterAktif.bulan : periodeAwal.bulan}
        tahunAwal={filterAktif ? filterAktif.tahun : periodeAwal.tahun}
      />

      <div className="row">
        <div className="col-md-12">
          <div style={{ marginBottom: "10px" }}>
            {bisaInputData(user) && (
              <Link
                className="btn"
                to={`/rl39/tambah/`}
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
              sheet="Data RL 39"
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

          <div className="row mt-3 mb-3">
            <div className="col-md-12">
              <div
                className={`${style["table-container"]} ${memuat ? style.memuat : ""}`}
                aria-busy={memuat}
              >
                <table className={style.table} ref={tableRef}>
                  <thead>
                    <tr>
                      <th style={{ width: "5%" }}>No.</th>
                      <th style={{ width: denganRS ? "22%" : "13%" }}>
                        {denganRS ? "Nama RS" : "Aksi"}
                      </th>
                      <th style={{ width: denganRS ? "53%" : "57%" }}>Jenis Kegiatan</th>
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

                    {dataRL.map((blok, iBlok) => (
                      <React.Fragment key={blok.rsId}>
                        {blok.grup.map((g, iGrup) => (
                          <React.Fragment key={g.groupId}>
                            <tr
                              className={`${style["group-row"]} ${
                                denganRS && iBlok > 0 && iGrup === 0 ? style["rs-awal"] : ""
                              }`}
                            >
                              <td>{g.groupNomor}</td>
                              {denganRS ? selNamaRS(blok) : <td></td>}
                              <td className={style["text-left"]}>{g.groupNama}</td>
                              <td className={style.angka}>{g.subTotal}</td>
                            </tr>
                            {g.details.map((d) => (
                              <tr key={d.id}>
                                <td>{d.no_jenis_kegiatan}</td>
                                {denganRS ? selNamaRS(blok) : selAksi(d)}
                                <td className={style["text-left"]}>
                                  &emsp;{d.nama_jenis_kegiatan}
                                </td>
                                <td className={style.angka}>{d.jumlah}</td>
                              </tr>
                            ))}
                          </React.Fragment>
                        ))}
                        <tr className={style["total-row"]}>
                          <td>99</td>
                          {denganRS ? selNamaRS(blok) : <td></td>}
                          <td>TOTAL</td>
                          <td className={style.angka}>{blok.total}</td>
                        </tr>
                      </React.Fragment>
                    ))}

                    {/* Total seluruh RS berdata (bukan hanya halaman ini) */}
                    {denganRS && adaIsi && totalSemua && pagination && pagination.totalRS > 1 && (
                      <tr className={style["grand-total-row"]}>
                        <td></td>
                        <td>Semua RS ({pagination.totalRS})</td>
                        <td>TOTAL SELURUH RS</td>
                        <td className={style.angka}>{totalSemua.jumlah}</td>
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
              {denganRS && adaIsi && totalSemua && pagination && pagination.totalRS > 1 && (
                <div className={style.info}>
                  Baris <strong>TOTAL SELURUH RS</strong> adalah jumlah seluruh{" "}
                  {pagination.totalRS} RS berdata, bukan hanya halaman ini.
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default RL39Manual;
