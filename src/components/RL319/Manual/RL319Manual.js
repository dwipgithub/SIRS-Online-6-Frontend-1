import React, { useState, useEffect, useRef } from "react";
import axios from "axios";
import jwt_decode from "jwt-decode";
import { useNavigate, Link } from "react-router-dom";
import { CheckCircle, ExclamationCircle } from "react-bootstrap-icons";
import style from "./RL319Manual.module.css";
import { ToastContainer, toast } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import { confirmAlert } from "react-confirm-alert";
import "react-confirm-alert/src/react-confirm-alert.css";
import { downloadExcel } from "react-export-table-to-excel";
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
// RL 3.19 tahunan: periode awal filter = tahun lalu
const TAHUN_AWAL = new Date().getFullYear() - 1;

const pesanError = (error, cadangan) =>
  (error && error.response && error.response.data && error.response.data.message) ||
  cadangan;

const noCaraBayar = (item) =>
  String((item.golongan_obat_rl_tiga_titik_sembilan_belas || {}).no);

// Baris induk "2" (Asuransi) & "4" (Gratis) adalah jumlah sub-barisnya:
// tidak bisa diubah/dihapus langsung dan tidak ikut dijumlahkan ke total.
const barisInduk = (item) => {
  const no = Number(noCaraBayar(item));
  return no === 2 || no === 4;
};

// Respons backend: header per RS berisi rl_tiga_titik_sembilan_belas_details.
// Diratakan menjadi baris detail (diberi rs_id & nama_rs dari header). Baris
// induk "2"/"4" disembunyikan bila RS tsb tidak punya sub-baris "2."/"4."
// (dihitung per RS, sama dengan perilaku sebelumnya untuk satu RS).
const ratakanData = (headers) => {
  const perRS = new Map();
  (headers || []).forEach((h) => {
    const kode = String(h.rs_id);
    if (!perRS.has(kode)) perRS.set(kode, []);
    (h.rl_tiga_titik_sembilan_belas_details || []).forEach((d) => {
      perRS.get(kode).push({ ...d, rs_id: kode, nama_rs: h.nama_rs });
    });
  });

  const hasil = [];
  perRS.forEach((baris) => {
    const punyaAnak2 = baris.some((item) => noCaraBayar(item).startsWith("2."));
    const punyaAnak4 = baris.some((item) => noCaraBayar(item).startsWith("4."));
    baris.forEach((item) => {
      const no = noCaraBayar(item);
      if (no === "2" && !punyaAnak2) return;
      if (no === "4" && !punyaAnak4) return;
      hasil.push(item);
    });
  });
  return hasil;
};

const KOLOM_ANGKA = [
  "ranap_pasien_keluar",
  "ranap_lama_dirawat",
  "jumlah_pasien_rajal",
  "rajal_lab",
  "rajal_radiologi",
  "rajal_lain_lain",
];

const RL319Manual = () => {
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

  // Parameter periode RL 3.19 bernama `tahun` (bukan `periode`)
  const muatData = async (params, tahun, page) => {
    const controller = mulaiPermintaan();
    try {
      const results = await axiosJWT.get("/apisirs6v2/rltigatitiksembilanbelas", {
        headers: { Authorization: `Bearer ${token}` },
        params: { ...params, tahun, page, limit: RS_PER_HALAMAN },
        signal: controller.signal,
      });
      setDataRL(ratakanData(results.data.data));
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
    muatData(params, tahun, 1);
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
      let parent;
      const currentData = await getRLTigaTitikSembilanBelasById(id);

      if (
        currentData.golongan_obat_rl_tiga_titik_sembilan_belas.no.includes("4.")
      ) {
        parent = await getParent(4, id);
      } else if (
        currentData.golongan_obat_rl_tiga_titik_sembilan_belas.no.includes("2.")
      ) {
        parent = await getParent(2, id);
      }

      if (parent) {
        await axiosJWT.patch(
          "/apisirs6v2/rltigatitiksembilanbelasdetail/" + parent.id,
          parent.data,
          customConfig,
        );
      }
      await axiosJWT.delete(
        `/apisirs6v2/rltigatitiksembilanbelas/${id}`,
        customConfig,
      );

      toast("Data Berhasil Dihapus", {
        position: toast.POSITION.TOP_RIGHT,
      });
      // muat ulang agar baris induk, total & pagination ikut diperbarui
      muatData(filterAktif.params, filterAktif.tahun, (pagination && pagination.page) || 1);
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

  // Baris induk (2/4) milik RS sendiri dikurangi nilai baris anak yang dihapus
  const getParent = async (filter, id) => {
    const response = await axiosJWT.get(
      "/apisirs6v2/rltigatitiksembilanbelasdetail/" + id,
      {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      },
    );

    const newResponse = await axiosJWT.get(
      "/apisirs6v2/rltigatitiksembilanbelas",
      {
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        params: {
          tahun: filterAktif.tahun,
        },
      },
    );

    let dataRLTigaTitikSembilanBelasDetails = [];
    const rlTigaTitikSembilanBelasDetails = newResponse.data.data.map(
      (value) => {
        return value.rl_tiga_titik_sembilan_belas_details;
      },
    );
    rlTigaTitikSembilanBelasDetails.forEach((element) => {
      element.forEach((value) => {
        dataRLTigaTitikSembilanBelasDetails.push(value);
      });
    });

    const parent = dataRLTigaTitikSembilanBelasDetails
      .filter((value) => {
        return (
          String(value.golongan_obat_rl_tiga_titik_sembilan_belas.no) ===
          String(filter)
        );
      })
      .map((value) => {
        return {
          id: value.id,
          data: {
            ranap_pasien_keluar:
              value.ranap_pasien_keluar -
              response.data.data.ranap_pasien_keluar,
            ranap_lama_dirawat:
              value.ranap_lama_dirawat - response.data.data.ranap_lama_dirawat,
            jumlah_pasien_rajal:
              value.jumlah_pasien_rajal -
              response.data.data.jumlah_pasien_rajal,
            rajal_lab: value.rajal_lab - response.data.data.rajal_lab,
            rajal_radiologi:
              value.rajal_radiologi - response.data.data.rajal_radiologi,
            rajal_lain_lain:
              value.rajal_lain_lain - response.data.data.rajal_lain_lain,
          },
        };
      });

    return parent[0];
  };

  const getRLTigaTitikSembilanBelasById = async (id) => {
    const response = await axiosJWT.get(
      "/apisirs6v2/rltigatitiksembilanbelasdetail/" + id,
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

  // Unduh data yang sedang tampil (halaman aktif) beserta baris Total
  function handleDownloadExcel() {
    if (!filterAktif || dataRL.length === 0) {
      toast("Belum ada data untuk diunduh", { position: toast.POSITION.TOP_RIGHT });
      return;
    }
    const header = [
      "No",
      ...(denganRS ? ["Kode RS", "Nama RS"] : []),
      "No. Cara Bayar",
      "Cara Pembayaran",
      "Pasien Rawat Inap Jumlah Pasien Dirawat",
      "Pasien Rawat Inap Jumlah Lama Dirawat",
      "Jumlah Pasien Rawat Jalan",
      "Jumlah Pasien Rawat Jalan Laboratorium",
      "Jumlah Pasien Rawat Jalan Radiologi",
      "Jumlah Pasien Rawat Jalan Radiologi Lain-lain",
    ];
    const body = dataRL.map((value, index) => [
      index + 1,
      ...(denganRS ? [value.rs_id, value.nama_rs || ""] : []),
      value.golongan_obat_rl_tiga_titik_sembilan_belas.no,
      value.golongan_obat_rl_tiga_titik_sembilan_belas.nama,
      ...KOLOM_ANGKA.map((k) => value[k]),
    ]);
    if (total) {
      body.push([
        "",
        ...(denganRS ? ["", ""] : []),
        "",
        "Total",
        ...KOLOM_ANGKA.map((k) => total[k]),
      ]);
    }

    downloadExcel({
      fileName: `RL_3_19_${filterAktif.tahun}`,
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
  const selKiri = (n) => `${style["sticky-column"]} ${style[`sticky-${n}`]}`;

  return (
    <div>
      <ToastContainer />
      <FilterRLModal
        show={show}
        onHide={() => setShow(false)}
        onApply={terapkanFilter}
        judul="RL 3.19 Cara Bayar"
        user={user}
        w={wilayah}
        rumahSakitSendiri={rumahSakit}
        maksPilih={MAKS_PILIH_RS}
        periodeTahunan
        tahunAwal={filterAktif ? filterAktif.tahun : TAHUN_AWAL}
      />

      <div className="row">
        <div className="col-sm-12">
          <div style={{ marginBottom: "10px" }}>
            {bisaInputData(user) && (
              <Link
                className="btn"
                to={`/rl319/tambah/`}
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

          {filterLabel.length > 0 ? (
            <div>
              <FilterSummary items={filterLabel} />
            </div>
          ) : (
            <></>
          )}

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
            <table
              className={`${style.table} ${denganRS ? style.denganRS : ""}`}
              style={{ width: "133%" }}
            >
              {/* Lebar kolom dalam persen dari lebar tabel (total 100%).
                  Kolom angka (4-9) selebar tulisan judulnya. Tabel = 133%
                  wadah (lihat style di <table>), sedangkan left sticky
                  dihitung dari wadah: left = 1.33 x jumlah persen kolom di
                  kirinya (RL319Manual.module.css). Ubah ketiganya bersamaan.
                  Tampilan banyak RS: kolom 2 (Nama RS) 14%, kolom 3 21%. */}
              <colgroup>
                <col style={{ width: "4.5%" }} />
                <col style={{ width: denganRS ? "14%" : "10%" }} />
                <col style={{ width: denganRS ? "21%" : "25%" }} />
                <col style={{ width: "12%" }} />
                <col style={{ width: "12%" }} />
                <col style={{ width: "14.5%" }} />
                <col style={{ width: "8%" }} />
                <col style={{ width: "7%" }} />
                <col style={{ width: "7%" }} />
              </colgroup>
              <thead className={style.thead}>
                <tr className="">
                  <th
                    className={`${style["sticky-header"]} ${style["sticky-1"]}`}
                    rowSpan={2}
                  >
                    No. Cara Bayar
                  </th>
                  <th
                    className={`${style["sticky-header"]} ${style["sticky-2"]}`}
                    rowSpan={2}
                  >
                    {denganRS ? "Nama RS" : "Aksi"}
                  </th>
                  <th
                    className={`${style["sticky-header"]} ${style["sticky-3"]}`}
                    rowSpan={2}
                  >
                    Cara Pembayaran
                  </th>
                  <th colSpan={2}>Pasien Rawat Inap</th>
                  <th
                    style={{ verticalAlign: "middle" }}
                    rowSpan={2}
                  >
                    Jumlah Pasien Rawat Jalan
                  </th>
                  <th colSpan={3}>Jumlah Pasien Rawat Jalan</th>
                </tr>
                <tr className={style["subheader-row"]}>
                  <th>Jumlah Pasien Keluar</th>
                  <th>Jumlah Lama Dirawat</th>
                  <th>Laboratorium</th>
                  <th>Radiologi</th>
                  <th>Lain-lain</th>
                </tr>
              </thead>
              <tbody>
                {filterAktif && !memuat && !adaIsi && (
                  <tr>
                    <td colSpan={9} className={style.kosong}>
                      Belum ada data untuk filter ini
                    </td>
                  </tr>
                )}

                {dataRL.map((value, index) => {
                  const rsAwal =
                    denganRS && index > 0 && dataRL[index - 1].rs_id !== value.rs_id;
                  return (
                    <tr key={value.id} className={rsAwal ? style["rs-awal"] : undefined}>
                      <td className={selKiri(1)}>
                        <input
                          type="text"
                          name="no"
                          className="form-control"
                          value={value.golongan_obat_rl_tiga_titik_sembilan_belas.no}
                          disabled={true}
                        />
                      </td>
                      {denganRS ? (
                        <td className={`${selKiri(2)} ${style["nama-rs"]}`}>
                          {value.nama_rs || "Rumah sakit"}
                          <small>{value.rs_id}</small>
                        </td>
                      ) : (
                        <td className={selKiri(2)}>
                          {bisaInputData(user) && !barisInduk(value) ? (
                            <div
                              style={{
                                display: "flex",
                                justifyContent: "center",
                                gap: "4px",
                              }}
                            >
                              <button
                                className="btn btn-danger"
                                style={{
                                  padding: "0.25rem 0.5rem",
                                  backgroundColor: "#FF6663",
                                  border: "1px solid #FF6663",
                                }}
                                type="button"
                                onClick={() => hapus(value.id)}
                              >
                                Hapus
                              </button>
                              <Link
                                to={`/rl319/ubah/${value.id}`}
                                className="btn btn-warning"
                                style={{
                                  padding: "0.25rem 0.5rem",
                                  backgroundColor: "#CFD35E",
                                  border: "1px solid #CFD35E",
                                  color: "#FFFFFF",
                                }}
                              >
                                Ubah
                              </Link>
                            </div>
                          ) : (
                            ""
                          )}
                        </td>
                      )}
                      <td className={selKiri(3)}>
                        <input
                          type="text"
                          name="golonganObat"
                          className="form-control"
                          value={value.golongan_obat_rl_tiga_titik_sembilan_belas.nama}
                          disabled={true}
                        />
                      </td>
                      {KOLOM_ANGKA.map((k) => (
                        <td key={k}>
                          <input
                            type="text"
                            name={k}
                            className="form-control"
                            value={value[k]}
                            disabled={true}
                          />
                        </td>
                      ))}
                    </tr>
                  );
                })}

                {adaIsi && total && (
                  <tr>
                    <td className={selKiri(1)}></td>
                    <td className={selKiri(2)}></td>
                    <td className={selKiri(3)}>
                      <strong>Total</strong>
                    </td>
                    {KOLOM_ANGKA.map((k) => (
                      <td key={k} className="text-center">
                        {total[k]}
                      </td>
                    ))}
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

export default RL319Manual;
