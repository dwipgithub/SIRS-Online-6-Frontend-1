// Tab SATUSEHAT RL 3.2 untuk Dinkes Provinsi, Dinkes Kab/Kota & Kemenkes.
// Aturan sama dengan tab SIRS: filter multi-RS (FilterRLModal + useWilayahRS),
// kolom Nama RS, pagination per RS. HANYA MEMBACA data SATUSEHAT yang sudah
// disimpan RS (tarik & simpan hanya bisa dilakukan akun RS).
import React, { useEffect, useRef, useState } from "react";
import axios from "axios";
import {
  CheckCircle,
  ExclamationCircle,
  Database,
} from "react-bootstrap-icons";
import tabel from "../Manual/RL32Manual.module.css";
import style from "./TabSatuSehatRL32.module.css";
import FilterSummary from "../../Shared/FilterSummary";
import FilterRLModal, { NAMA_BULAN } from "../../Shared/FilterRLModal";
import useWilayahRS from "../../Shared/useWilayahRS";
import { useCSRFTokenContext } from "../../Context/CSRFTokenContext";

const MAKS_PILIH_RS = 100;
const RS_PER_HALAMAN = 10;
const angka = (v) => parseInt(v, 10) || 0;

const KOLOM = [
  "pasien_awal_bulan",
  "pasien_masuk",
  "pasien_pindahan",
  "pasien_dipindahkan",
  "pasien_keluar_hidup",
  "pasien_keluar_mati_kurang_dari_48_jam",
  "pasien_keluar_mati_lebih_dari_atau_sama_dengan_48_jam",
  "pasien_wanita_keluar_mati_kurang_dari_48_jam",
  "pasien_wanita_keluar_mati_lebih_dari_atau_sama_dengan_48_jam",
  "jumlah_lama_dirawat",
  "pasien_akhir_bulan",
  "jumlah_hari_perawatan",
  "rincian_hari_perawatan_kelas_VVIP",
  "rincian_hari_perawatan_kelas_VIP",
  "rincian_hari_perawatan_kelas_1",
  "rincian_hari_perawatan_kelas_2",
  "rincian_hari_perawatan_kelas_3",
  "rincian_hari_perawatan_kelas_khusus",
  "jumlah_alokasi_tempat_tidur_awal_bulan",
];

const formatWaktu = (v) => {
  const d = new Date(v);
  return isNaN(d)
    ? ""
    : d.toLocaleString("id-ID", {
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
};

const awal = new Date(new Date().getFullYear(), new Date().getMonth() - 1, 1);

const TabSatuSehatWilayahRL32 = ({ user }) => {
  const { CSRFToken } = useCSRFTokenContext();
  const [token, setToken] = useState("");
  const [show, setShow] = useState(false);
  const [filterAktif, setFilterAktif] = useState(null); // { params, periode, bulan, tahun }
  const [filterLabel, setFilterLabel] = useState([]);
  const [hasil, setHasil] = useState(null); // { rows, pagination, rsTanpaOrganisasi }
  const [memuat, setMemuat] = useState(false);
  const [pesan, setPesan] = useState("");
  const permintaan = useRef(null);

  const ambilToken = async () => {
    const r = await axios.get("/apisirs6v2/token", {
      headers: { "XSRF-TOKEN": CSRFToken },
    });
    return r.data.accessToken;
  };

  useEffect(() => {
    ambilToken()
      .then(setToken)
      .catch(() => {});
    return () => permintaan.current && permintaan.current.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const wilayah = useWilayahRS({ user, api: axios, token, aktif: !!token });

  const muat = async (params, periode, page) => {
    if (permintaan.current) permintaan.current.abort();
    const c = new AbortController();
    permintaan.current = c;
    setMemuat(true);
    setPesan("");
    try {
      const r = await axios.get("/apisirs6v2/rltigatitikduasatusehat", {
        headers: { Authorization: `Bearer ${await ambilToken()}` },
        params: { ...params, periode, page, limit: RS_PER_HALAMAN },
        signal: c.signal,
      });
      setHasil(r.data.data);
    } catch (error) {
      if (axios.isCancel(error)) return;
      setHasil(null);
      setPesan(
        (error.response &&
          error.response.data &&
          error.response.data.message) ||
          "Data SATUSEHAT gagal dimuat."
      );
    } finally {
      if (permintaan.current === c) {
        permintaan.current = null;
        setMemuat(false);
      }
    }
  };

  const terapkanFilter = ({ rs, semuaWilayah, namaWilayah, bulan, tahun }) => {
    const periode = `${tahun}-${bulan}`;
    const params = semuaWilayah || { rsId: rs.map((r) => r.id).join(";") };
    setFilterAktif({ params, periode, bulan, tahun });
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
    setHasil(null);
    muat(params, periode, 1);
  };

  const baris = (hasil && hasil.rows) || [];
  const pagination = hasil && hasil.pagination;
  const halaman = pagination ? pagination.page : 1;
  const totalHalaman = pagination ? pagination.totalHalaman : 0;
  const nomorAwalRS = (halaman - 1) * RS_PER_HALAMAN;
  const selKiri = (n) => `${tabel["sticky-column"]} ${tabel[`sticky-${n}`]}`;

  // Waktu simpan per RS (ditampilkan di bawah nama RS)
  const disimpanRS = new Map();
  baris.forEach((r) => {
    const t = disimpanRS.get(r.rs_id);
    if (!t || new Date(r.disimpan) > new Date(t))
      disimpanRS.set(r.rs_id, r.disimpan);
  });

  return (
    <div>
      <FilterRLModal
        show={show}
        onHide={() => setShow(false)}
        onApply={terapkanFilter}
        judul="RL 3.2 Rawat Inap — SATUSEHAT"
        user={user}
        w={wilayah}
        rumahSakitSendiri={null}
        maksPilih={MAKS_PILIH_RS}
        bulanAwal={filterAktif ? filterAktif.bulan : awal.getMonth() + 1}
        tahunAwal={filterAktif ? filterAktif.tahun : awal.getFullYear()}
      />

      <div className={style.alat}>
        <button
          type="button"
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
      </div>

      <div className="mt-2">
        <FilterSummary items={filterLabel} />
      </div>

      <div className={`${style.status} ${style.statusKosong}`}>
        <Database size={15} />
        <span>
          Menampilkan data SATUSEHAT yang <strong>sudah disimpan</strong> oleh
          masing-masing rumah sakit. Penarikan data dari SATUSEHAT dilakukan
          oleh rumah sakit.
        </span>
      </div>

      {pesan && (
        <div className={`${style.info} ${style.peringatan}`} role="alert">
          <ExclamationCircle size={15} />
          <span>{pesan}</span>
        </div>
      )}

      {pagination && (
        <div className={`${tabel.stats} mt-2`}>
          <div className={tabel.stat}>
            <span className={tabel.statValue}>{pagination.rsDipilih}</span>
            <span className={tabel.statLabel}>RS dipilih</span>
          </div>
          <div className={`${tabel.stat} ${tabel.statOk}`}>
            <CheckCircle size={16} />
            <span className={tabel.statValue}>{pagination.totalRS}</span>
            <span className={tabel.statLabel}>sudah ada data SATUSEHAT</span>
          </div>
          <div className={`${tabel.stat} ${tabel.statWarn}`}>
            <ExclamationCircle size={16} />
            <span className={tabel.statValue}>{pagination.rsTanpaData}</span>
            <span className={tabel.statLabel}>belum ada data</span>
          </div>
        </div>
      )}
      {hasil && hasil.rsTanpaOrganisasi > 0 && (
        <div className={tabel.info}>
          {hasil.rsTanpaOrganisasi} RS terpilih belum memiliki Organization ID
          SATUSEHAT.
        </div>
      )}

      {/* Tabel selalu tampil, seperti tab SIRS */}
      <div
        className={`${tabel["table-container"]} ${memuat ? tabel.memuat : ""} mt-2`}
        aria-busy={memuat}
      >
        <table className={`${tabel.table} ${tabel.denganRS}`}>
          <thead className={tabel.thead}>
            <tr>
              <th
                className={`${tabel["sticky-header"]} ${tabel["sticky-1"]}`}
                rowSpan="2"
                style={{ width: "3%" }}
              >
                No.
              </th>
              <th
                className={`${tabel["sticky-header"]} ${tabel["sticky-2"]}`}
                rowSpan="2"
                style={{ width: "10%" }}
              >
                Nama RS
              </th>
              <th
                className={`${tabel["sticky-header"]} ${tabel["sticky-3"]}`}
                rowSpan="2"
                style={{ width: "8%" }}
              >
                Jenis Pelayanan
              </th>
              <th rowSpan="2" style={{ width: "4%" }}>
                Pasien Awal Bulan
              </th>
              <th rowSpan="2" style={{ width: "4%" }}>
                Pasien Masuk
              </th>
              <th rowSpan="2" style={{ width: "4%" }}>
                Pasien Pindahan
              </th>
              <th rowSpan="2" style={{ width: "4%" }}>
                Pasien Dipindahkan
              </th>
              <th rowSpan="2" style={{ width: "4%" }}>
                Pasien Keluar Hidup
              </th>
              <th colSpan="2" style={{ width: "8%" }}>
                Pasien Pria Keluar Mati
              </th>
              <th colSpan="2" style={{ width: "8%" }}>
                Pasien Wanita Keluar Mati
              </th>
              <th rowSpan="2" style={{ width: "4%" }}>
                Jumlah Lama Dirawat
              </th>
              <th rowSpan="2" style={{ width: "4%" }}>
                Pasien Akhir Bulan
              </th>
              <th rowSpan="2" style={{ width: "4%" }}>
                Jumlah Hari Perawatan
              </th>
              <th colSpan="6" style={{ width: "20%" }}>
                Rincian Hari Perawatan Per Kelas
              </th>
              <th rowSpan="2" style={{ width: "4%" }}>
                Jumlah Alokasi TT Awal Bulan
              </th>
            </tr>
            <tr className={tabel["subheader-row"]}>
              <th>{"< 48 jam"}</th>
              <th>{">= 48 jam"}</th>
              <th>{"< 48 jam"}</th>
              <th>{">= 48 jam"}</th>
              <th>VVIP</th>
              <th>VIP</th>
              <th>1</th>
              <th>2</th>
              <th>3</th>
              <th>Khusus</th>
            </tr>
          </thead>
          <tbody>
            {!memuat && hasil && baris.length === 0 && (
              <tr>
                <td colSpan={3 + KOLOM.length} className={tabel.kosong}>
                  Belum ada data SATUSEHAT tersimpan untuk rumah sakit & periode
                  ini
                </td>
              </tr>
            )}
            {baris.map((r, i) => {
              const rsAwal = i === 0 || baris[i - 1].rs_id !== r.rs_id;
              return (
                <tr
                  key={`${r.rs_id}-${r.code}-${i}`}
                  className={rsAwal && i > 0 ? tabel["rs-awal"] : undefined}
                >
                  <td className={`${selKiri(1)} ${tabel.angka}`}>{i + 1}</td>
                  <td className={`${selKiri(2)} ${tabel["nama-rs"]}`}>
                    {r.nama_rs || "Rumah sakit"}
                    <small>
                      {r.rs_id}
                      {rsAwal && disimpanRS.get(r.rs_id)
                        ? ` · disimpan ${formatWaktu(disimpanRS.get(r.rs_id))}`
                        : ""}
                    </small>
                  </td>
                  <td className={selKiri(3)}>
                    {r.jenis_pelayanan || (
                      <span className={style.tanpaNama}>Tanpa nama</span>
                    )}
                  </td>
                  {KOLOM.map((k) => (
                    <td key={k} className={tabel.angka}>
                      {angka(r[k])}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {pagination && totalHalaman > 1 && (
        <nav className={tabel.pagination} aria-label="Halaman rumah sakit">
          <span className={tabel["pagination-info"]}>
            RS {nomorAwalRS + 1}–
            {Math.min(nomorAwalRS + RS_PER_HALAMAN, pagination.totalRS)} dari{" "}
            {pagination.totalRS} RS berdata
          </span>
          <div className={tabel["pagination-tombol"]}>
            <button
              type="button"
              className="btn"
              disabled={halaman <= 1 || memuat}
              onClick={() =>
                muat(filterAktif.params, filterAktif.periode, halaman - 1)
              }
            >
              ‹ Sebelumnya
            </button>
            <span className={tabel["pagination-halaman"]}>
              Halaman {halaman} / {totalHalaman}
            </span>
            <button
              type="button"
              className="btn"
              disabled={halaman >= totalHalaman || memuat}
              onClick={() =>
                muat(filterAktif.params, filterAktif.periode, halaman + 1)
              }
            >
              Berikutnya ›
            </button>
          </div>
        </nav>
      )}
    </div>
  );
};

export default TabSatuSehatWilayahRL32;
