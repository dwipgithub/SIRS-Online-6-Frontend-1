// Tab SIRS RL 3.3 Rawat Darurat. Dipanggil dari ../RL33.js
// Pola filter & tampilan multi-RS sama dengan ../../RL32/Manual/RL32Manual.js.
import React, { useState, useEffect, useRef } from "react";
import axios from "axios";
import jwt_decode from "jwt-decode";
import { useNavigate, Link } from "react-router-dom";
import { CheckCircle, ExclamationCircle } from "react-bootstrap-icons";
import style from "./RL33Manual.module.css";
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

// Lebar 3 kolom kiri yang menempel (offset sticky ada di RL33Manual.module.css)
const LEBAR_KOLOM = { no: "70px", aksi: "150px", namaRS: "220px", jenis: "260px" };

// Kolom angka sesuai urutan di tabel
const KOLOM = [
  { judul: "Total Pasien Rujukan", kunci: "total_pasien_rujukan" },
  { judul: "Total Pasien Non Rujukan", kunci: "total_pasien_non_rujukan" },
  { judul: "Tindak Lanjut Pelayanan Dirawat", kunci: "tlp_dirawat" },
  { judul: "Tindak Lanjut Pelayanan Dirujuk", kunci: "tlp_dirujuk" },
  { judul: "Tindak Lanjut Pelayanan Pulang", kunci: "tlp_pulang" },
  { judul: "Mati di IGD (L)", kunci: "m_igd_laki" },
  { judul: "Mati di IGD (P)", kunci: "m_igd_perempuan" },
  { judul: "DOA (L)", kunci: "doa_laki" },
  { judul: "DOA (P)", kunci: "doa_perempuan" },
  { judul: "Luka-luka (L)", kunci: "luka_laki" },
  { judul: "Luka-luka (P)", kunci: "luka_perempuan" },
  { judul: "False Emergency", kunci: "false_emergency" },
];

const JUMLAH_KOLOM_TABEL = 3 + KOLOM.length;

// Baris induk (no 1 Bedah, no 2 Non Bedah) berisi jumlah sub-barisnya:
// tidak bisa diubah/dihapus langsung
const barisInduk = (value) =>
  Number(value.jenis_pelayanan_rl_tiga_titik_tiga.no) === 1 ||
  Number(value.jenis_pelayanan_rl_tiga_titik_tiga.no) === 2;

// Data dari backend: header per RS per periode berisi rl_tiga_titik_tiga_details
const ratakanDetail = (headers) => {
  const hasil = [];
  (headers || []).forEach((h) => {
    (h.rl_tiga_titik_tiga_details || []).forEach((d) => {
      hasil.push({ ...d, rs_id: d.rs_id || h.rs_id, nama_rs: d.nama_rs || h.nama_rs });
    });
  });
  return hasil;
};

const pesanError = (error, cadangan) =>
  (error && error.response && error.response.data && error.response.data.message) ||
  cadangan;

const RL33Manual = () => {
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
      const results = await axiosJWT.get("/apisirs6v2/rltigatitiktiga", {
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
      setDataRL(ratakanDetail(results.data.data));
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

  // Hapus baris (peran RS). Nilai baris induk (no 1/2) dikurangi lebih dulu.
  const hapusData = async (id) => {
    const customConfig = {
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
        "XSRF-TOKEN": CSRFToken,
      },
    };
    try {
      let parent;
      const currentData = await getRLTigaTitikTigaById(id);

      if (currentData.jenis_pelayanan_rl_tiga_titik_tiga.no.includes("1.")) {
        parent = await getParent(1, id);
      } else if (
        currentData.jenis_pelayanan_rl_tiga_titik_tiga.no.includes("2.")
      ) {
        parent = await getParent(2, id);
      }

      if (parent) {
        await axiosJWT.patch(
          `/apisirs6v2/rltigatitiktigadetail/${parent.id}`,
          parent.data,
          customConfig,
        );
      }
      await axiosJWT.delete(`/apisirs6v2/rltigatitiktiga/${id}`, customConfig);

      toast("Data Berhasil Dihapus", {
        position: toast.POSITION.TOP_RIGHT,
      });
      // muat ulang agar total & pagination ikut diperbarui
      muatData(filterAktif, (pagination && pagination.page) || 1);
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

  // Baris induk (no = filter) dengan nilai dikurangi nilai baris yang dihapus
  const getParent = async (filter, id) => {
    const response = await axiosJWT.get(
      "/apisirs6v2/rltigatitiktigadetail/" + id,
      {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      },
    );

    const newResponse = await axiosJWT.get("/apisirs6v2/rltigatitiktiga", {
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      params: {
        rsId: rumahSakit.id,
        tahun: filterAktif.tahun,
        bulan: filterAktif.bulan,
      },
    });

    const parent = ratakanDetail(newResponse.data.data)
      .filter((value) => {
        return (
          String(value.jenis_pelayanan_rl_tiga_titik_tiga.no) === String(filter)
        );
      })
      .map((value) => {
        const data = {};
        KOLOM.forEach(({ kunci }) => {
          data[kunci] = value[kunci] - response.data.data[kunci];
        });
        return { id: value.id, data };
      });

    return parent[0];
  };

  const getRLTigaTitikTigaById = async (id) => {
    const response = await axiosJWT.get(
      "/apisirs6v2/rltigatitiktigadetail/" + id,
      {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      },
    );

    return response.data.data;
  };

  // Peran selain RS melihat banyak RS: kolom ke-2 berisi Nama RS (bukan Aksi)
  const denganRS = bisaPilihBanyakRS(user);

  // Baris yang ditampilkan: hanya jenis pelayanan yang berisi pasien
  const barisTampil = dataRL.filter(
    (value) => value.total_pasien_rujukan > 0 || value.total_pasien_non_rujukan > 0,
  );

  // Unduh data yang sedang tampil (halaman ini)
  function handleDownloadExcel() {
    if (!filterAktif) {
      toast("Terapkan filter terlebih dahulu", { position: toast.POSITION.TOP_RIGHT });
      return;
    }
    const header = [
      "No",
      ...(denganRS ? ["Kode RS", "Nama RS"] : []),
      "No Pelayanan",
      "Jenis Pelayanan",
      ...KOLOM.map((k) => k.judul),
    ];

    const body = barisTampil.map((value, index) => [
      index + 1,
      ...(denganRS ? [value.rs_id || "", value.nama_rs || ""] : []),
      value.jenis_pelayanan_rl_tiga_titik_tiga.no,
      value.jenis_pelayanan_rl_tiga_titik_tiga.nama,
      ...KOLOM.map((k) => value[k.kunci]),
    ]);

    downloadExcel({
      fileName: `RL 3.3 Rawat Darurat - ${NAMA_BULAN[filterAktif.bulan - 1]} ${filterAktif.tahun}`,
      sheet: "RL33",
      tablePayload: {
        header,
        body: body,
      },
    });
  }

  const halaman = pagination ? pagination.page : 1;
  const totalHalaman = pagination ? pagination.totalHalaman : 0;
  const nomorAwalRS = (halaman - 1) * RS_PER_HALAMAN;
  const adaIsi = barisTampil.length > 0;

  const sel = (n, tambahan = "") => `${style[`sticky-${n}`]} ${tambahan}`.trim();

  const barisAngka = (sumber) =>
    KOLOM.map((k) => (
      <td key={k.kunci} className={style.angka}>
        {sumber[k.kunci]}
      </td>
    ));

  return (
    // Isi tab SIRS; wadah halaman, judul & animasi ada di ../RL33.js
    <div>
      <ToastContainer />
      <FilterRLModal
        show={show}
        onHide={() => setShow(false)}
        onApply={terapkanFilter}
        judul="RL 3.3 Rawat Darurat"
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
                to={`/rl33/tambah/`}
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
              <table className={`${style.table} ${denganRS ? style.denganRS : ""}`}>
                <thead className={style.thead}>
                  <tr>
                    <th
                      style={{ width: LEBAR_KOLOM.no }}
                      rowSpan={2}
                      className={sel(1)}
                    >
                      No Pelayanan
                    </th>
                    <th
                      style={{ width: denganRS ? LEBAR_KOLOM.namaRS : LEBAR_KOLOM.aksi }}
                      rowSpan={2}
                      className={sel(2)}
                    >
                      {denganRS ? "Nama RS" : "Aksi"}
                    </th>
                    <th
                      style={{ width: LEBAR_KOLOM.jenis }}
                      rowSpan={2}
                      className={sel(3)}
                    >
                      Jenis Pelayanan
                    </th>
                    <th colSpan={2}>Total Pasien</th>
                    <th colSpan={3}>Tindak Lanjut Pelayanan</th>
                    <th colSpan={2}>Mati di IGD</th>
                    <th colSpan={2}>DOA</th>
                    <th colSpan={2}>Luka-luka</th>
                    <th style={{ verticalAlign: "middle" }} rowSpan={2}>
                      False Emergency
                    </th>
                  </tr>
                  <tr className={style["subheader-row"]}>
                    <th>Rujukan</th>
                    <th>Non Rujukan</th>
                    <th>Dirawat</th>
                    <th>Dirujuk</th>
                    <th>Pulang</th>
                    <th style={{ width: "5%" }}>Laki-laki</th>
                    <th style={{ width: "5%" }}>Perempuan</th>
                    <th style={{ width: "5%" }}>Laki-laki</th>
                    <th style={{ width: "5%" }}>Perempuan</th>
                    <th style={{ width: "5%" }}>Laki-laki</th>
                    <th style={{ width: "5%" }}>Perempuan</th>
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

                  {barisTampil.map((value, index) => {
                    const rsAwal =
                      denganRS && index > 0 && barisTampil[index - 1].rs_id !== value.rs_id;
                    return (
                      <tr key={value.id} className={rsAwal ? style["rs-awal"] : undefined}>
                        <td className={sel(1)}>
                          {value.jenis_pelayanan_rl_tiga_titik_tiga.no}
                        </td>
                        {denganRS ? (
                          <td className={sel(2, `${style["nama-rs"]} ${style.kiri}`)}>
                            {value.nama_rs || "Rumah sakit"}
                            <small>{value.rs_id}</small>
                          </td>
                        ) : (
                          <td className={sel(2)}>
                            {bisaInputData(user) && !barisInduk(value) && (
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
                                  to={`/rl33/ubah/${value.id}`}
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
                        <td className={sel(3, style.kiri)}>
                          {value.jenis_pelayanan_rl_tiga_titik_tiga.nama}
                        </td>
                        {barisAngka(value)}
                      </tr>
                    );
                  })}

                  {adaIsi && total && (
                    <tr className={style["total-row"]}>
                      <td className={sel(1)}></td>
                      <td className={sel(2)}></td>
                      <td className={sel(3)} style={{ textAlign: "center" }}>
                        <strong>Total</strong>
                      </td>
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
            {denganRS && adaIsi && total && pagination && pagination.totalRS > 1 && (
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

export default RL33Manual;
