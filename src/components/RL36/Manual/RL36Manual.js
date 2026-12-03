import React, { useState, useEffect, useRef } from "react";
import axios from "axios";
import jwt_decode from "jwt-decode";
import { useNavigate, Link } from "react-router-dom";
import { CheckCircle, ExclamationCircle } from "react-bootstrap-icons";
import style from "./RL36Manual.module.css";
import { confirmAlert } from "react-confirm-alert";
import { ToastContainer, toast } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import "react-confirm-alert/src/react-confirm-alert.css";
import { downloadExcel } from "react-export-table-to-excel";
import { useCSRFTokenContext } from "../../Context/CSRFTokenContext";
import FilterSummary from "../../Shared/FilterSummary";
import FilterRLModal from "../../Shared/FilterRLModal";
import useWilayahRS from "../../Shared/useWilayahRS";
import { bisaInputData, bisaPilihBanyakRS, isRS } from "../../../utils/peran";

// Batas dari backend (middleware/AksesRL.js): pilihan RS satu per satu
// dikirim lewat URL (rsId=A;B;..). "Pilih semua" (semuaWilayah=1) tidak dibatasi.
const MAKS_PILIH_RS = 100;
// Jumlah RS per halaman tabel (pagination per RS, sama dengan RL 3.2)
const RS_PER_HALAMAN = 10;

// Default periode RL 3.6 (bulanan): bulan lalu
const BULAN_LALU = new Date(new Date().getFullYear(), new Date().getMonth() - 1, 1);
const BULAN_DEFAULT = BULAN_LALU.getMonth() + 1;
const TAHUN_DEFAULT = BULAN_LALU.getFullYear();

// Kolom angka sesuai urutan di tabel (setelah No., Aksi/Nama RS, Jenis Kegiatan)
const KOLOM = [
  { kunci: "rmRumahSakit", judul: "Rujukan Medis Rumah Sakit" },
  { kunci: "rmBidan", judul: "Rujukan Medis Bidan" },
  { kunci: "rmPuskesmas", judul: "Rujukan Medis Puskesmas" },
  { kunci: "rmFaskesLainnya", judul: "Rujukan Medis Faskes Lainnya" },
  { kunci: "rmHidup", judul: "Jumlah Hidup Rujukan Medis" },
  { kunci: "rmMati", judul: "Jumlah Mati Rujukan Medis" },
  { kunci: "rmTotal", judul: "Total Rujukan Medis" },
  { kunci: "rnmHidup", judul: "Jumlah Hidup Rujukan Non Medis" },
  { kunci: "rnmMati", judul: "Jumlah Mati Rujukan Non Medis" },
  { kunci: "rnmTotal", judul: "Total Rujukan Non Medis" },
  { kunci: "nrHidup", judul: "Jumlah Hidup Non Rujukan" },
  { kunci: "nrMati", judul: "Jumlah Mati Non Rujukan" },
  { kunci: "nrTotal", judul: "Total Non Rujukan" },
  { kunci: "dirujuk", judul: "Dirujuk" },
];

const JUMLAH_KOLOM_TABEL = 3 + KOLOM.length;

const angka = (v) => parseInt(v, 10) || 0;

const nolSemua = () => {
  const n = {};
  KOLOM.forEach((k) => (n[k.kunci] = 0));
  return n;
};

const tambahkan = (tujuan, sumber) =>
  KOLOM.forEach((k) => (tujuan[k.kunci] += angka(sumber[k.kunci])));

const pesanError = (error, cadangan) =>
  (error && error.response && error.response.data && error.response.data.message) ||
  cadangan;

// Susun baris detail satu RS menjadi grup -> kegiatan dengan jumlah per grup
// (sama dengan perhitungan sebelumnya: urut jenis_kegiatan_id, grup tanpa id
// tidak ditampilkan).
const susunGrup = (rows) => {
  const urut = [...rows].sort(
    (a, b) => angka(a.jenis_kegiatan_id) - angka(b.jenis_kegiatan_id)
  );
  const grupMap = new Map();
  const grup = [];
  urut.forEach((value) => {
    const jk = value.jenis_kegiatan_rl_tiga_titik_enam || {};
    const gh = jk.group_jenis_kegiatan_header_rl_tiga_titik_enam || {};
    const idGrup = jk.group_jenis_kegiatan_id;
    if (idGrup == null) return;
    if (!grupMap.has(idGrup)) {
      const g = { id: idGrup, no: gh.no, nama: gh.nama, nilai: nolSemua(), kegiatan: [] };
      grupMap.set(idGrup, g);
      grup.push(g);
    }
    const g = grupMap.get(idGrup);
    g.kegiatan.push({ ...value, jenisKegiatanNo: jk.no, jenisKegiatanNama: jk.nama });
    tambahkan(g.nilai, value);
  });
  return grup.filter((g) => g.nama != null);
};

// Data dari backend sudah terurut per RS; kelompokkan per RS lalu susun grup
const kelompokkanPerRS = (rows) => {
  const perRS = [];
  rows.forEach((row) => {
    const akhir = perRS[perRS.length - 1];
    if (akhir && akhir.rs_id === row.rs_id) akhir.rows.push(row);
    else perRS.push({ rs_id: row.rs_id, nama_rs: row.nama_rs, rows: [row] });
  });
  return perRS.map((rs) => ({
    rs_id: rs.rs_id,
    nama_rs: rs.nama_rs,
    grup: susunGrup(rs.rows),
  }));
};

const RL36Manual = () => {
  const [filterLabel, setFilterLabel] = useState([]);
  const [rumahSakit, setRumahSakit] = useState(null); // profil RS sendiri (peran RS)
  // { params, bulan, tahun, jumlahRS, kodeRS } — params: {rsId} atau {semuaWilayah,...}
  const [filterAktif, setFilterAktif] = useState(null);

  const [dataRL, setDataRL] = useState([]); // [{ rs_id, nama_rs, grup }]
  const [total, setTotal] = useState(null); // jumlah seluruh RS terpilih
  const [pagination, setPagination] = useState(null);
  const [memuat, setMemuat] = useState(false);

  const [token, setToken] = useState("");
  const [expire, setExpire] = useState("");
  const [show, setShow] = useState(false);
  const [user, setUser] = useState({});
  const navigate = useNavigate();
  const permintaanAktif = useRef(null);
  const { CSRFToken } = useCSRFTokenContext();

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

  // Parameter periode RL 3.6 tetap bernama `tahun` berisi "YYYY-M-01"
  const muatData = async (filter, page) => {
    const controller = mulaiPermintaan();
    try {
      const results = await axiosJWT.get("/apisirs6v2/rltigatitikenam", {
        headers: { Authorization: `Bearer ${token}` },
        params: {
          ...filter.params,
          tahun: `${filter.tahun}-${filter.bulan}-01`,
          page,
          limit: RS_PER_HALAMAN,
        },
        signal: controller.signal,
      });
      setDataRL(kelompokkanPerRS(results.data.data || []));
      setTotal(results.data.total || null);
      setPagination(results.data.pagination || null);
    } catch (error) {
      if (axios.isCancel(error)) return;
      toast(pesanError(error, "Gagal mengambil data"), { position: toast.POSITION.TOP_RIGHT });
    } finally {
      selesaiPermintaan(controller);
    }
  };

  // Dari modal filter
  const terapkanFilter = ({ rs, semuaWilayah, namaWilayah, bulan, tahun }) => {
    const params = semuaWilayah || { rsId: rs.map((r) => r.id).join(";") };
    const filter = {
      params,
      bulan,
      tahun,
      jumlahRS: rs.length,
      kodeRS: rs.length === 1 ? rs[0].id : null,
    };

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
      await axiosJWT.delete(`/apisirs6v2/rltigatitikenam/${id}`, customConfig);
      toast("Data Berhasil Dihapus", { position: toast.POSITION.TOP_RIGHT });
      // muat ulang agar jumlah grup, total & pagination ikut diperbarui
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
  const halaman = pagination ? pagination.page : 1;
  const totalHalaman = pagination ? pagination.totalHalaman : 0;
  const nomorAwalRS = (halaman - 1) * RS_PER_HALAMAN;
  const adaIsi = dataRL.length > 0;

  // Download: data yang sedang tampil (RS pada halaman aktif), baris kegiatan
  const handleDownloadExcel = () => {
    if (!adaIsi) {
      toast("Tidak ada data untuk diunduh", { position: toast.POSITION.TOP_RIGHT });
      return;
    }
    const header = [
      "No",
      ...(denganRS ? ["Kode RS", "Nama RS"] : []),
      "No Kegiatan",
      "Jenis Kegiatan",
      ...KOLOM.map((k) => k.judul),
    ];
    const body = [];
    dataRL.forEach((rs) =>
      rs.grup.forEach((g) =>
        g.kegiatan.forEach((value) => {
          body.push([
            body.length + 1,
            ...(denganRS ? [rs.rs_id, rs.nama_rs || ""] : []),
            value.jenisKegiatanNo,
            value.jenisKegiatanNama,
            ...KOLOM.map((k) => value[k.kunci]),
          ]);
        })
      )
    );
    const namaFile = filterAktif
      ? `RL_3_6_${filterAktif.kodeRS || "banyakRS"}_${filterAktif.tahun}-${filterAktif.bulan}` +
        (totalHalaman > 1 ? `_hal${halaman}` : "")
      : "RL_3_6";

    downloadExcel({
      fileName: namaFile,
      sheet: "RL 3.6",
      tablePayload: { header, body },
    });
  };

  const selAngka = (nilai) =>
    KOLOM.map((k) => (
      <td key={k.kunci} className={style.angka}>
        {nilai[k.kunci]}
      </td>
    ));

  // Sel kolom ke-2: Nama RS (banyak RS) atau kosong (baris grup peran RS)
  const selNamaRS = (rs) => (
    <td className={`${style["col-aksi"]} ${style["nama-rs"]}`}>
      {rs.nama_rs || "Rumah sakit"}
      <small>{rs.rs_id}</small>
    </td>
  );

  const selAksi = (value2) => (
    <td className={style["col-aksi"]}>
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
            onClick={() => hapus(value2.id)}
          >
            Hapus
          </button>
          <Link
            to={`/rl36/ubah/${value2.id}`}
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
  );

  return (
    // Isi tab SIRS; wadah halaman & judul ada di ../RL36.js
    <div>
      <ToastContainer />
      <FilterRLModal
        show={show}
        onHide={() => setShow(false)}
        onApply={terapkanFilter}
        judul="RL 3.6 Kebidanan"
        user={user}
        w={wilayah}
        rumahSakitSendiri={rumahSakit}
        maksPilih={MAKS_PILIH_RS}
        bulanAwal={filterAktif ? filterAktif.bulan : BULAN_DEFAULT}
        tahunAwal={filterAktif ? filterAktif.tahun : TAHUN_DEFAULT}
      />
      <div className="row">
        <div className="col-md-12">
          <div style={{ marginBottom: "10px" }}>
            {bisaInputData(user) && (
              <Link
                className="btn"
                to={`/rl36/tambah/`}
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

          <div
            className={`${style["table-container"]} mt-2 ${memuat ? style.memuat : ""}`}
            aria-busy={memuat}
          >
            <table className={`${style.table} ${denganRS ? style.denganRS : ""}`}>
              <thead>
                <tr>
                  <th rowSpan={2} className={style["col-no"]}>
                    No.
                  </th>
                  <th rowSpan={2} className={style["col-aksi"]}>
                    {denganRS ? "Nama RS" : "Aksi"}
                  </th>
                  <th rowSpan={2} className={style["col-jenis"]}>
                    Jenis Kegiatan
                  </th>
                  <th colSpan={7}>Rujukan Medis</th>
                  <th colSpan={3}>Rujukan Non Medis</th>
                  <th colSpan={3}>Non Rujukan</th>
                  <th rowSpan={2}>Dirujuk</th>
                </tr>
                <tr className={style["subheader-row"]}>
                  <th>Rumah Sakit</th>
                  <th>Bidan</th>
                  <th>Puskesmas</th>
                  <th>Faskes Lainnya</th>
                  <th>Jumlah Hidup</th>
                  <th>Jumlah Mati</th>
                  <th>Total Rujukan Medis</th>
                  <th>Jumlah Hidup</th>
                  <th>Jumlah Mati</th>
                  <th>Total Rujukan Non Medis</th>
                  <th>Jumlah Hidup</th>
                  <th>Jumlah Mati</th>
                  <th>Total Non Rujukan</th>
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
                {dataRL.map((rs, indexRS) => (
                  <React.Fragment key={rs.rs_id}>
                    {rs.grup.map((g, indexGrup) => (
                      <React.Fragment key={`${rs.rs_id}-${g.id}`}>
                        <tr
                          className={`${style["group-row"]} ${
                            denganRS && indexRS > 0 && indexGrup === 0 ? style["rs-awal"] : ""
                          }`}
                        >
                          <td className={style["col-no"]}>{g.no}</td>
                          {denganRS ? selNamaRS(rs) : <td className={style["col-aksi"]}></td>}
                          <td className={style["col-jenis"]}>{g.nama}</td>
                          {selAngka(g.nilai)}
                        </tr>
                        {g.kegiatan.map((value2) => (
                          <tr key={value2.id}>
                            <td className={style["col-no"]}>{value2.jenisKegiatanNo}</td>
                            {denganRS ? selNamaRS(rs) : selAksi(value2)}
                            <td className={style["col-jenis"]}>{value2.jenisKegiatanNama}</td>
                            {selAngka(value2)}
                          </tr>
                        ))}
                      </React.Fragment>
                    ))}
                  </React.Fragment>
                ))}
                {denganRS && adaIsi && total && pagination && pagination.totalRS > 1 && (
                  <tr className={style["total-row"]}>
                    <td className={style["col-no"]}></td>
                    <td className={style["col-aksi"]}></td>
                    <td className={style["col-jenis"]}>Total Seluruh RS</td>
                    {selAngka(total)}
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
          {denganRS && adaIsi && total && pagination && pagination.totalRS > 1 && (
            <div className={style.info}>
              Baris <strong>Total Seluruh RS</strong> adalah jumlah seluruh{" "}
              {pagination.totalRS} RS berdata, bukan hanya halaman ini.
              {totalHalaman > 1 && (
                <> Tombol <strong>Download</strong> mengunduh RS pada halaman yang sedang tampil.</>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default RL36Manual;
