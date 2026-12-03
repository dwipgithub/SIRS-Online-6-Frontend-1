// Tab SIRS RL 3.5 Rawat Jalan. Dipanggil dari ../RL35.js
// Pola filter & tampilan multi-RS sama dengan ../../RL32/Manual/RL32Manual.js.
import React, { useState, useEffect, useRef } from "react";
import axios from "axios";
import jwt_decode from "jwt-decode";
import { useNavigate, Link } from "react-router-dom";
import { CheckCircle, ExclamationCircle } from "react-bootstrap-icons";
import style from "./RL35Manual.module.css";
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

// Kolom angka sesuai urutan di tabel
const KOLOM = [
  "kunjungan_pasien_dalam_kabkota_laki",
  "kunjungan_pasien_dalam_kabkota_perempuan",
  "kunjungan_pasien_luar_kabkota_laki",
  "kunjungan_pasien_luar_kabkota_perempuan",
  "total_kunjungan",
];

const JUMLAH_KOLOM_TABEL = 3 + KOLOM.length;

// Baris khusus (bukan kegiatan) yang tidak ikut dijumlah:
// no 66 = pembagi rata-rata (diisi user), no 77 = rata-rata, no 99 = total.
// jenis_kegiatan_id 35/99/66 dipertahankan dari logika sebelumnya.
const noKegiatan = (value) => Number(value.jenis_kegiatan_rl_tiga_titik_lima?.no);
const barisKhusus = (value) =>
  [66, 77, 99].includes(noKegiatan(value)) ||
  [35, 99, 66].includes(Number(value.jenis_kegiatan_id));

// Total & rata-rata kunjungan per hari untuk baris satu RS.
// Rata-rata = total / nilai baris pembagi (no 66), sama seperti di form
// tambah; bila pembagi kosong/0 hasilnya 0 (bukan Infinity/NaN).
const hitungRingkasan = (baris) => {
  const total = {};
  KOLOM.forEach((k) => {
    total[k] = 0;
  });
  baris.forEach((value) => {
    if (barisKhusus(value)) return;
    KOLOM.forEach((k) => {
      total[k] += Number(value[k]) || 0;
    });
  });
  const pembagi =
    baris.find((value) => noKegiatan(value) === 66) ||
    baris.find((value) => Number(value.jenis_kegiatan_id) === 35) ||
    {};
  const rata = {};
  KOLOM.forEach((k) => {
    const bagi = Number(pembagi[k]);
    rata[k] = bagi > 0 ? Math.ceil(total[k] / bagi) : 0;
  });
  return { total, rata };
};

// Kelompokkan baris per RS (urutan RS mengikuti backend)
const kelompokkanPerRS = (rows) => {
  const grup = [];
  rows.forEach((r) => {
    const akhir = grup[grup.length - 1];
    if (akhir && akhir.rs_id === r.rs_id) akhir.baris.push(r);
    else grup.push({ rs_id: r.rs_id, nama_rs: r.nama_rs, baris: [r] });
  });
  return grup.map((g) => ({ ...g, ...hitungRingkasan(g.baris) }));
};

const pesanError = (error, cadangan) =>
  (error && error.response && error.response.data && error.response.data.message) ||
  cadangan;

const RL35Manual = () => {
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

  // Parameter periode backend bernama `tahun` berisi tanggal awal bulan
  const muatData = async (params, periode, page) => {
    const controller = mulaiPermintaan();
    try {
      const results = await axiosJWT.get("/apisirs6v2/rltigatitiklima", {
        headers: { Authorization: `Bearer ${token}` },
        params: { ...params, tahun: periode, page, limit: RS_PER_HALAMAN },
        signal: controller.signal,
      });
      setDataRL(Array.isArray(results.data.data) ? results.data.data : []);
      setTotal(results.data.total || null);
      setPagination(results.data.pagination || null);
    } catch (error) {
      if (axios.isCancel(error)) return;
      setDataRL([]);
      toast(pesanError(error, "Gagal memuat data, silakan coba lagi"), {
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
    setNamaFile(
      "rl35_" +
        (rs.length === 1 ? rs[0].id : `${rs.length}RS`) +
        "_" +
        periode,
    );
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
      await axiosJWT.delete(`/apisirs6v2/rltigatitiklima/${id}`, customConfig);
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
  const grupRS = kelompokkanPerRS(dataRL);
  const adaIsi = dataRL.length > 0;

  const halaman = pagination ? pagination.page : 1;
  const totalHalaman = pagination ? pagination.totalHalaman : 0;
  const nomorAwalRS = (halaman - 1) * RS_PER_HALAMAN;

  const selAngka = (nilai, k) => (
    <td key={k} style={{ textAlign: "center", verticalAlign: "middle" }}>
      {nilai[k]}
    </td>
  );

  // Kolom ke-2 baris ringkasan: nama RS (banyak RS) atau kosong (peran RS)
  const selRS = (grup) =>
    denganRS ? (
      <td className={style["nama-rs"]}>
        {grup.nama_rs || "Rumah sakit"}
        <small>{grup.rs_id}</small>
      </td>
    ) : (
      <td></td>
    );

  let nomor = 0;

  return (
    // Isi tab SIRS; wadah halaman, judul & animasi ada di ../RL35.js
    <div>
      <ToastContainer />
      <FilterRLModal
        show={show}
        onHide={() => setShow(false)}
        onApply={terapkanFilter}
        judul="RL 3.5 Rawat Jalan"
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
                to={`/rl35/tambah/`}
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
            {/* Mengunduh isi tabel yang sedang tampil (halaman ini) */}
            <DownloadTableExcel
              filename={namafile}
              sheet="data RL 35"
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
                disabled={!filterAktif || !adaIsi}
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

          <div className="mt-3">
            <div
              className={`${style["table-container"]} ${memuat ? style.memuat : ""}`}
              aria-busy={memuat}
            >
              <table className={style.table} ref={tableRef}>
                <thead>
                  <tr className={style.thead}>
                    <th
                      rowSpan={2}
                      style={{ width: "4%", verticalAlign: "middle" }}
                    >
                      No.
                    </th>
                    <th
                      rowSpan={2}
                      style={{ width: denganRS ? "22%" : "15%", verticalAlign: "middle" }}
                    >
                      {denganRS ? "Nama RS" : "Aksi"}
                    </th>
                    <th
                      rowSpan={2}
                      style={{ width: denganRS ? "28%" : "35%", verticalAlign: "middle" }}
                    >
                      Jenis Kegiatan
                    </th>
                    <th colSpan={2} style={{ textAlign: "center" }}>
                      Kunjungan Pasien Dalam Kota
                    </th>
                    <th colSpan={2} style={{ textAlign: "center" }}>
                      Kunjungan Pasien Luar Kota
                    </th>
                    <th rowSpan={2} style={{ verticalAlign: "middle" }}>
                      Total Kunjungan{" "}
                    </th>
                  </tr>
                  <tr className={style["subheader-row"]}>
                    <th style={{ verticalAlign: "middle" }}>Laki-Laki</th>
                    <th style={{ verticalAlign: "middle" }}>Perempuan</th>
                    <th style={{ verticalAlign: "middle" }}>Laki-Laki</th>
                    <th style={{ verticalAlign: "middle" }}>Perempuan</th>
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

                  {grupRS.map((grup, gi) => (
                    <React.Fragment key={grup.rs_id}>
                      {grup.baris.map((value, bi) => {
                        nomor += 1;
                        const rsAwal = denganRS && gi > 0 && bi === 0;
                        return (
                          <tr key={value.id} className={rsAwal ? style["rs-awal"] : undefined}>
                            <td style={{ textAlign: "center", verticalAlign: "middle" }}>
                              {nomor}
                            </td>
                            {denganRS ? (
                              <td className={style["nama-rs"]}>
                                {value.nama_rs || "Rumah sakit"}
                                <small>{value.rs_id}</small>
                              </td>
                            ) : (
                              <td style={{ textAlign: "center", verticalAlign: "middle" }}>
                                {bisaInputData(user) && (
                                  <div
                                    style={{
                                      display: "flex",
                                      justifyContent: "space-between",
                                      alignItems: "center",
                                      width: "100%",
                                    }}
                                  >
                                    <button
                                      className="btn btn-danger"
                                      style={{
                                        margin: "0 5px 0 0",
                                        backgroundColor: "#FF6663",
                                        border: "1px solid #FF6663",
                                        flex: "1",
                                      }}
                                      type="button"
                                      onClick={() => hapus(value.id)}
                                    >
                                      Hapus
                                    </button>
                                    <Link
                                      to={`/rl35/ubah/${value.id}`}
                                      className="btn btn-warning"
                                      style={{
                                        margin: "0 5px 0 0",
                                        backgroundColor: "#CFD35E",
                                        border: "1px solid #CFD35E",
                                        color: "#FFFFFF",
                                        flex: "1",
                                      }}
                                    >
                                      Ubah
                                    </Link>
                                  </div>
                                )}
                              </td>
                            )}
                            <td style={{ textAlign: "left", verticalAlign: "middle" }}>
                              {(value.jenis_kegiatan_rl_tiga_titik_lima || {}).nama}
                            </td>
                            {KOLOM.map((k) => selAngka(value, k))}
                          </tr>
                        );
                      })}

                      {/* Total & rata-rata per RS (sama dengan tampilan satu RS sebelumnya) */}
                      {Number(grup.total.total_kunjungan) !== 0 && (
                        <tr className={style["subtotal-row"]}>
                          <td style={{ textAlign: "center", verticalAlign: "middle" }}>{99}</td>
                          {selRS(grup)}
                          <td style={{ textAlign: "left", verticalAlign: "middle" }}>Total</td>
                          {KOLOM.map((k) => selAngka(grup.total, k))}
                        </tr>
                      )}
                      {Number(grup.rata.total_kunjungan) !== 0 && (
                        <tr className={style["subtotal-row"]}>
                          <td style={{ textAlign: "center", verticalAlign: "middle" }}>{77}</td>
                          {selRS(grup)}
                          <td style={{ textAlign: "left", verticalAlign: "middle" }}>
                            Rata-rata kunjungan per hari
                          </td>
                          {KOLOM.map((k) => selAngka(grup.rata, k))}
                        </tr>
                      )}
                    </React.Fragment>
                  ))}

                  {/* Total seluruh RS terpilih (dari backend, semua halaman) */}
                  {denganRS && adaIsi && total && pagination && pagination.totalRS > 1 && (
                    <tr className={style["total-row"]}>
                      <td></td>
                      <td></td>
                      <td style={{ textAlign: "left", verticalAlign: "middle" }}>
                        Total seluruh RS
                      </td>
                      {KOLOM.map((k) => selAngka(total, k))}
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
                Baris <strong>Total seluruh RS</strong> adalah jumlah seluruh{" "}
                {pagination.totalRS} RS berdata, bukan hanya halaman ini.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default RL35Manual;
