// Tab SATUSEHAT RL 5.1 Morbiditas Pasien Rawat Jalan. Dipanggil dari ../RL51.js.
// Sama dengan RL 4.1 (../../RL41/SATUSEHAT/TabSatuSehatRL41.js), beda kolom:
//   kasus baru per golongan umur (L/P) + jumlah kunjungan pasien (L/P).
// Data per bulan bisa ribuan kode ICD, sehingga berbeda dari RL lain:
//   - Data tersimpan & pratinjau diambil PER HALAMAN dari server (50 ICD), dengan
//     pencarian kode/nama diagnosis; urut dari jumlah kasus baru terbanyak.
//   - Pratinjau disimpan sebagai draft di server; Simpan cukup mengirim ID draft.
//   - Rincian 25 golongan umur (L/P) selalu ditampilkan, seperti formulir.
//   - RS: data sendiri (Filter, Tarik, Simpan/Batal).
//     Dinkes/Kemenkes: REKAP WILAYAH per kode ICD (jumlah semua RS terpilih), baca saja.
// Backend: controllers/RLLimaTitikSatuSatuSehatController.js
import React, { useEffect, useRef, useState } from "react";
import axios from "axios";
import {
  ArrowClockwise,
  CloudDownload,
  Database,
  ExclamationTriangle,
  ExclamationCircle,
  CheckCircle,
  Save,
  XLg,
} from "react-bootstrap-icons";
import tabel from "../../RL32/Manual/RL32Manual.module.css";
import bilah from "../../RL32/SATUSEHAT/TabSatuSehatRL32.module.css";
import gaya from "../../Shared/SatuSehat/TabSatuSehatRL.module.css";
import gaya41 from "../../RL41/SATUSEHAT/TabSatuSehatRL41.module.css";
import FilterRLModal, { NAMA_BULAN } from "../../Shared/FilterRLModal";
import FilterSummary from "../../Shared/FilterSummary";
import useWilayahRS from "../../Shared/useWilayahRS";
import { useCSRFTokenContext } from "../../Context/CSRFTokenContext";
import { bisaPilihBanyakRS } from "../../../utils/peran";

const URL_API = "/apisirs6v2/rllimatitiksatusatusehat";
const PER_HALAMAN = 50;
const MAKS_PILIH_RS = 100;

// 25 golongan umur [kolom, label] — nama kolom mengikuti formulir SIRS RL 5.1 (sama dengan backend)
const UMUR = [
  ["golongan_umur_kurang_1_jam", "< 1 Jam"],
  ["golongan_umur_1_23_jam", "1 - 23 Jam"],
  ["golongan_umur_1_7_hari", "1 - 7 Hari"],
  ["golongan_umur_8_28_hari", "8 - 28 Hari"],
  ["golongan_umur_29_hari_kurang_3_bulan", "29 Hari - <3 Bulan"],
  ["golongan_umur_3_kurang_6_bulan", "3 - <6 Bulan"],
  ["golongan_umur_6_11_bulan", "6 - 11 Bulan"],
  ["golongan_umur_1_4_tahun", "1 - 4 Tahun"],
  ["golongan_umur_5_9_tahun", "5 - 9 Tahun"],
  ["golongan_umur_10_14_tahun", "10 - 14 Tahun"],
  ["golongan_umur_15_19_tahun", "15 - 19 Tahun"],
  ["golongan_umur_20_24_tahun", "20 - 24 Tahun"],
  ["golongan_umur_25_29_tahun", "25 - 29 Tahun"],
  ["golongan_umur_30_34_tahun", "30 - 34 Tahun"],
  ["golongan_umur_35_39_tahun", "35 - 39 Tahun"],
  ["golongan_umur_40_44_tahun", "40 - 44 Tahun"],
  ["golongan_umur_45_49_tahun", "45 - 49 Tahun"],
  ["golongan_umur_50_54_tahun", "50 - 54 Tahun"],
  ["golongan_umur_55_59_tahun", "55 - 59 Tahun"],
  ["golongan_umur_60_64_tahun", "60 - 64 Tahun"],
  ["golongan_umur_65_69_tahun", "65 - 69 Tahun"],
  ["golongan_umur_70_74_tahun", "70 - 74 Tahun"],
  ["golongan_umur_75_79_tahun", "75 - 79 Tahun"],
  ["golongan_umur_80_84_tahun", "80 - 84 Tahun"],
  ["golongan_umur_lebih_sama_85_tahun", "≥ 85 Tahun"],
];
const KOLOM_RINGKAS = [
  "jumlah_kunjungan_pasien_laki_laki",
  "jumlah_kunjungan_pasien_perempuan",
];
const KOLOM_UMUR = UMUR.flatMap(([kolom]) => [
  `${kolom}_laki_laki`,
  `${kolom}_perempuan`,
]);

const angka = (v) => parseInt(v, 10) || 0;
const fmt = (v) => angka(v).toLocaleString("id-ID");
const formatWaktu = (v) => {
  const d = new Date(String(v || "").replace(" ", "T"));
  return isNaN(d)
    ? ""
    : d.toLocaleString("id-ID", {
        day: "numeric",
        month: "long",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
};
const pesanDari = (e, c) =>
  (e && e.response && e.response.data && e.response.data.message) || c;
const tombolFilter = {
  fontSize: "18px",
  backgroundColor: "#779D9E",
  color: "#FFFFFF",
};
const awalBulan = () =>
  new Date(new Date().getFullYear(), new Date().getMonth() - 1, 1);

// ---------- Tabel bersama ----------
const TabelRL51 = ({
  rows,
  total,
  nomorAwal,
  denganRS,
  pratinjau,
  memuat,
  pesanKosong,
}) => {
  // urutan kolom seperti formulir: kasus baru per golongan umur, lalu jumlah kunjungan pasien
  const kolom = [...KOLOM_UMUR, ...KOLOM_RINGKAS];
  return (
    <>
      <p className={gaya41.keterangan}>
        Angka per golongan umur = <strong>kasus baru</strong>; kolom terakhir =
        seluruh <strong>kunjungan</strong> pasien (kasus baru dan lama).
      </p>
      <div
        className={`${tabel["table-container"]} ${memuat ? tabel.memuat : ""}`}
        aria-busy={memuat}
      >
        <table
          className={`${tabel.table} ${gaya.tabel} ${gaya41.tabelKelompok}`}
        >
          <thead className={tabel.thead}>
            <tr>
              <th className={`${gaya.kiri} ${gaya.no}`} rowSpan={3}>
                No.
              </th>
              <th
                className={`${gaya.kiri} ${gaya.jenis}`}
                rowSpan={3}
                style={{ width: "26%" }}
              >
                Kode ICD &amp; Diagnosis
              </th>
              {denganRS && <th rowSpan={3}>Jumlah RS</th>}
              {/* judul kelompok seperti formulir: Jumlah Kasus Baru Menurut Golongan Umur, lalu Jumlah Kunjungan Pasien */}
              <th colSpan={UMUR.length * 2} className={gaya41.judulKelompok}>
                <span>Jumlah Kasus Baru Menurut Golongan Umur</span>
              </th>
              <th colSpan={2} rowSpan={2}>
                Jumlah Kunjungan Pasien
              </th>
            </tr>
            <tr className={gaya41.barisUmur}>
              {UMUR.map(([a, label]) => (
                <th key={a} colSpan={2}>
                  {label}
                </th>
              ))}
            </tr>
            <tr className={tabel["subheader-row"]}>
              {UMUR.map(([a]) => (
                <React.Fragment key={a}>
                  <th>L</th>
                  <th>P</th>
                </React.Fragment>
              ))}
              <th>L</th>
              <th>P</th>
            </tr>
          </thead>
          <tbody>
            {!memuat && rows.length === 0 && (
              <tr>
                <td
                  colSpan={2 + (denganRS ? 1 : 0) + kolom.length}
                  className={tabel.kosong}
                >
                  {pesanKosong}
                </td>
              </tr>
            )}
            {rows.map((r, i) => {
              const baru = pratinjau && r.status === "baru";
              const lama = (pratinjau && r.lama) || {};
              return (
                <tr
                  key={`${r.kode_icd}-${i}`}
                  className={baru ? bilah.barisBaru : undefined}
                >
                  <td className={`${gaya.kiri} ${gaya.no} ${tabel.angka}`}>
                    {nomorAwal + i + 1}
                  </td>
                  <td className={`${gaya.kiri} ${gaya.jenis}`}>
                    <span className={gaya41.kode}>{r.kode_icd}</span>{" "}
                    {r.diagnosis || (
                      <span className={bilah.tanpaNama}>Tanpa nama</span>
                    )}
                    {baru && <span className={bilah.labelBaru}>baru</span>}
                  </td>
                  {denganRS && (
                    <td className={tabel.angka}>{fmt(r.jumlah_rs)}</td>
                  )}
                  {kolom.map((k) => {
                    const berubah = Object.prototype.hasOwnProperty.call(
                      lama,
                      k
                    );
                    return (
                      <td
                        key={k}
                        className={`${tabel.angka} ${berubah ? bilah.selBerubah : ""}`}
                        title={
                          berubah
                            ? `Tersimpan: ${fmt(lama[k])} → SATUSEHAT: ${fmt(r[k])}`
                            : undefined
                        }
                      >
                        {berubah && (
                          <span className={bilah.nilaiLama}>
                            {fmt(lama[k])}
                          </span>
                        )}
                        {fmt(r[k])}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
            {rows.length > 0 && total && (
              <tr className={tabel["total-row"]}>
                <td className={`${gaya.kiri} ${gaya.no}`}></td>
                <td className={`${gaya.kiri} ${gaya.jenis}`}>
                  Total (semua halaman)
                </td>
                {denganRS && <td></td>}
                {kolom.map((k) => (
                  <td key={k} className={tabel.angka}>
                    {fmt(total[k])}
                  </td>
                ))}
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  );
};

const Halaman = ({ pagination, memuat, ke }) =>
  pagination && pagination.totalHalaman > 1 ? (
    <nav className={tabel.pagination} aria-label="Halaman kode ICD">
      <span className={tabel["pagination-info"]}>
        {fmt((pagination.page - 1) * pagination.limit + 1)}–
        {fmt(
          Math.min(pagination.page * pagination.limit, pagination.totalBaris)
        )}{" "}
        dari {fmt(pagination.totalBaris)} kode ICD
      </span>
      <div className={tabel["pagination-tombol"]}>
        <button
          type="button"
          className="btn"
          disabled={pagination.page <= 1 || memuat}
          onClick={() => ke(pagination.page - 1)}
        >
          ‹ Sebelumnya
        </button>
        <span className={tabel["pagination-halaman"]}>
          Halaman {pagination.page} / {pagination.totalHalaman}
        </span>
        <button
          type="button"
          className="btn"
          disabled={pagination.page >= pagination.totalHalaman || memuat}
          onClick={() => ke(pagination.page + 1)}
        >
          Berikutnya ›
        </button>
      </div>
    </nav>
  ) : null;

// Kotak pencarian dengan jeda ketik (tidak memanggil server tiap huruf)
const useCariTertunda = (onCari) => {
  const [cari, setCari] = useState("");
  const jeda = useRef(null);
  const ubah = (v) => {
    setCari(v);
    clearTimeout(jeda.current);
    jeda.current = setTimeout(() => onCari(v), 400);
  };
  useEffect(() => () => clearTimeout(jeda.current), []);
  return [cari, ubah, setCari];
};

// =====================================================================
// Tampilan akun RS
// =====================================================================
const TampilanRS = ({ user }) => {
  const { CSRFToken } = useCSRFTokenContext();
  const [show, setShow] = useState(false);
  const [rumahSakit, setRumahSakit] = useState(null);
  const [periode, setPeriode] = useState(null); // { bulan, tahun }
  const [tersimpan, setTersimpan] = useState(null); // respons GET
  const [pratinjau, setPratinjau] = useState(null); // { draft, ringkasan, total, diambil, ... }
  const [halamanPratinjau, setHalamanPratinjau] = useState(null); // { rows, pagination }
  const [hanyaBerubah, setHanyaBerubah] = useState(false);
  const [proses, setProses] = useState("");
  const [pesan, setPesan] = useState(null);
  const wilayah = useWilayahRS({ user, api: axios, token: "", aktif: false });
  const awal = awalBulan();
  const permintaan = useRef(null);

  const token = async () =>
    (
      await axios.get("/apisirs6v2/token", {
        headers: { "XSRF-TOKEN": CSRFToken },
      })
    ).data.accessToken;

  useEffect(() => {
    if (!user || !user.satKerId) return;
    token()
      .then((t) =>
        axios.get(`/apisirs6v2/rumahsakit/${user.satKerId}`, {
          headers: { Authorization: `Bearer ${t}` },
        })
      )
      .then((r) => setRumahSakit(r.data.data))
      .catch(() =>
        setRumahSakit({
          id: user.satKerId,
          nama: user.nama || `RS ${user.satKerId}`,
        })
      );
    return () => permintaan.current && permintaan.current.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user && user.satKerId]);

  const jalan = async (jenis, fn) => {
    if (permintaan.current) permintaan.current.abort();
    const c = new AbortController();
    permintaan.current = c;
    setProses(jenis);
    setPesan(null);
    try {
      await fn(c.signal, await token());
    } catch (e) {
      if (!axios.isCancel(e))
        setPesan({
          jenis: "gagal",
          teks: pesanDari(e, "Permintaan gagal, silakan coba lagi."),
        });
    } finally {
      if (permintaan.current === c) {
        permintaan.current = null;
        setProses("");
      }
    }
  };

  const muatTersimpan = (p, page = 1, cari = "") =>
    jalan("tampil", async (signal, t) => {
      const r = await axios.get(URL_API, {
        headers: { Authorization: `Bearer ${t}` },
        params: {
          periode: `${p.tahun}-${p.bulan}`,
          page,
          limit: PER_HALAMAN,
          cari,
        },
        signal,
      });
      setTersimpan(r.data.data);
    });

  const muatHalamanDraft = (page = 1, cari = "", berubah = hanyaBerubah) =>
    jalan("halaman", async (signal, t) => {
      const r = await axios.get(`${URL_API}/pratinjau/${pratinjau.draft}`, {
        headers: { Authorization: `Bearer ${t}` },
        params: {
          page,
          limit: PER_HALAMAN,
          cari,
          hanyaBerubah: berubah ? "1" : "0",
        },
        signal,
      });
      setHalamanPratinjau(r.data.data);
    });

  const [cari, ubahCari, setCari] = useCariTertunda((v) =>
    pratinjau ? muatHalamanDraft(1, v) : periode && muatTersimpan(periode, 1, v)
  );

  const terapkan = ({ bulan, tahun }) => {
    setShow(false);
    const p = { bulan, tahun };
    setPeriode(p);
    setPratinjau(null);
    setHalamanPratinjau(null);
    setCari("");
    muatTersimpan(p, 1, "");
  };

  const tarik = () =>
    jalan("tarik", async (signal, t) => {
      const r = await axios.get(`${URL_API}/pratinjau`, {
        headers: { Authorization: `Bearer ${t}` },
        params: { periode: `${periode.tahun}-${periode.bulan}` },
        signal,
      });
      setPratinjau(r.data.data);
      setHalamanPratinjau({
        rows: r.data.data.rows,
        pagination: r.data.data.pagination,
      });
      setHanyaBerubah(false);
      setCari("");
    });

  const simpan = () =>
    jalan("simpan", async (signal, t) => {
      const r = await axios.post(
        URL_API,
        { draft: pratinjau.draft },
        {
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${t}`,
            "XSRF-TOKEN": CSRFToken,
          },
          signal,
        }
      );
      setPratinjau(null);
      setHalamanPratinjau(null);
      setCari("");
      const res = await axios.get(URL_API, {
        headers: { Authorization: `Bearer ${t}` },
        params: {
          periode: `${periode.tahun}-${periode.bulan}`,
          page: 1,
          limit: PER_HALAMAN,
        },
        signal,
      });
      setTersimpan(res.data.data);
      setPesan({
        jenis: "sukses",
        teks: `${r.data.message} (${fmt(r.data.data.jumlah_icd)} kode ICD).`,
      });
    });

  const batal = () => {
    setPratinjau(null);
    setHalamanPratinjau(null);
    setCari("");
    setPesan(null);
    if (periode) muatTersimpan(periode, 1, "");
  };

  const labelPeriode = periode
    ? `${NAMA_BULAN[periode.bulan - 1]} ${periode.tahun}`
    : "";
  const sibuk = !!proses;
  const rg = pratinjau && pratinjau.ringkasan;
  const data = pratinjau ? halamanPratinjau : tersimpan;
  const rows = (data && data.rows) || [];
  const pagination = data && data.pagination;
  const adaTersimpan = !!(
    tersimpan &&
    tersimpan.pagination &&
    tersimpan.pagination.totalBaris
  );

  return (
    <div>
      <FilterRLModal
        show={show}
        onHide={() => setShow(false)}
        onApply={terapkan}
        judul="RL 5.1 Morbiditas Pasien Rawat Jalan — SATUSEHAT"
        user={user}
        w={wilayah}
        rumahSakitSendiri={rumahSakit}
        bulanAwal={periode ? periode.bulan : awal.getMonth() + 1}
        tahunAwal={periode ? periode.tahun : awal.getFullYear()}
      />

      <div className={bilah.alat}>
        <button
          type="button"
          className="btn"
          style={tombolFilter}
          onClick={() => setShow(true)}
          disabled={sibuk}
        >
          {proses === "tampil" ? "Memuat…" : "Filter"}
        </button>
        {periode && !pratinjau && (
          <button
            type="button"
            className={`${bilah.tombol} ${bilah.tombolSekunder}`}
            onClick={tarik}
            disabled={sibuk}
          >
            {proses === "tarik" ? (
              <ArrowClockwise size={14} className={bilah.putar} />
            ) : (
              <CloudDownload size={14} />
            )}
            {proses === "tarik"
              ? "Menarik…"
              : adaTersimpan
                ? "Tarik ulang dari SATUSEHAT"
                : "Tarik dari SATUSEHAT"}
          </button>
        )}
      </div>

      {periode && (
        <div className="mt-2">
          <FilterSummary
            items={[
              {
                label: "Rumah Sakit",
                value: rumahSakit ? rumahSakit.nama : "-",
              },
              {
                label: "Organization ID",
                value:
                  (pratinjau && pratinjau.organization_id) ||
                  (tersimpan && tersimpan.organization_id) ||
                  "-",
              },
              { label: "Periode", value: labelPeriode },
            ]}
          />
        </div>
      )}

      {pesan && (
        <div
          className={`${bilah.info} ${pesan.jenis === "gagal" ? bilah.peringatan : ""}`}
          role={pesan.jenis === "gagal" ? "alert" : "status"}
        >
          {pesan.jenis === "gagal" ? (
            <ExclamationTriangle size={15} />
          ) : (
            <CheckCircle size={15} />
          )}
          <span>{pesan.teks}</span>
        </div>
      )}

      {periode && !pratinjau && adaTersimpan && !sibuk && (
        <div className={bilah.status}>
          <Database size={15} />
          <span>
            Data tersimpan <strong>{labelPeriode}</strong> · disimpan{" "}
            {formatWaktu(tersimpan.disimpan)} ·{" "}
            {fmt(tersimpan.pagination.totalBaris)} kode ICD
          </span>
        </div>
      )}

      {pratinjau && (
        <div className={`${bilah.pratinjau} ${gaya.pratinjauBawah}`}>
          <div className={bilah.pratinjauTeks}>
            <ExclamationTriangle size={16} />
            <div>
              <strong>Pratinjau — data belum disimpan.</strong> Data SATUSEHAT{" "}
              {labelPeriode} · diambil {formatWaktu(pratinjau.diambil)} ·{" "}
              {fmt(rg.jumlah_icd)} kode ICD.
              <div className={bilah.ringkasBeda}>
                {!rg.adaTersimpan
                  ? "Belum ada data tersimpan; seluruh data ini akan disimpan sebagai data baru."
                  : rg.baru || rg.berubah || rg.hilang
                    ? [
                        rg.berubah
                          ? `${fmt(rg.berubah)} kode ICD berubah`
                          : null,
                        rg.baru ? `${fmt(rg.baru)} kode ICD baru` : null,
                        rg.hilang
                          ? `${fmt(rg.hilang)} kode ICD tidak ada lagi`
                          : null,
                      ]
                        .filter(Boolean)
                        .join(" · ") +
                      " dibanding data tersimpan (ditandai di tabel)."
                    : "Sama persis dengan data tersimpan."}{" "}
                Pratinjau berlaku {pratinjau.berlaku_menit || 30} menit.
                {rg.rentangTakDikenal &&
                  rg.rentangTakDikenal.length > 0 &&
                  ` Rentang umur tidak dikenal: ${rg.rentangTakDikenal.join(", ")}.`}
              </div>
            </div>
          </div>
          <div className={bilah.pratinjauAksi}>
            <button
              type="button"
              className={`${bilah.tombol} ${bilah.tombolBatal}`}
              onClick={batal}
              disabled={sibuk}
            >
              <XLg size={12} /> Batal
            </button>
            <button
              type="button"
              className={`${bilah.tombol} ${bilah.tombolSimpan}`}
              onClick={simpan}
              disabled={sibuk || !rg.jumlah_icd}
              title={
                !rg.jumlah_icd
                  ? "Tidak ada data SATUSEHAT untuk disimpan"
                  : undefined
              }
            >
              {proses === "simpan" ? (
                <ArrowClockwise size={14} className={bilah.putar} />
              ) : (
                <Save size={14} />
              )}
              {proses === "simpan" ? "Menyimpan…" : "Simpan"}
            </button>
          </div>
        </div>
      )}

      {periode && (
        <div className={gaya41.alatTabel}>
          <input
            type="search"
            className={gaya41.cari}
            placeholder="Cari kode ICD atau nama diagnosis…"
            value={cari}
            onChange={(e) => ubahCari(e.target.value)}
            aria-label="Cari kode ICD atau diagnosis"
          />
          <div>
            {pratinjau && rg.adaTersimpan && (
              <label className={gaya41.saklar}>
                <input
                  type="checkbox"
                  checked={hanyaBerubah}
                  onChange={(e) => {
                    setHanyaBerubah(e.target.checked);
                    muatHalamanDraft(1, cari, e.target.checked);
                  }}
                />
                Hanya yang baru/berubah
              </label>
            )}
          </div>
        </div>
      )}

      <TabelRL51
        rows={rows}
        total={pratinjau ? pratinjau.total : tersimpan && tersimpan.total}
        nomorAwal={pagination ? (pagination.page - 1) * pagination.limit : 0}
        pratinjau={!!pratinjau}
        memuat={sibuk}
        pesanKosong={
          !periode
            ? ""
            : cari
              ? `Tidak ada kode ICD yang cocok dengan "${cari}"`
              : pratinjau
                ? "SATUSEHAT tidak mengirim data untuk periode ini"
                : "Belum ada data SATUSEHAT tersimpan untuk periode ini. Tekan Tarik dari SATUSEHAT untuk melihat pratinjau."
        }
      />
      <Halaman
        pagination={pagination}
        memuat={sibuk}
        ke={(page) =>
          pratinjau
            ? muatHalamanDraft(page, cari)
            : muatTersimpan(periode, page, cari)
        }
      />
    </div>
  );
};

// =====================================================================
// Tampilan Dinkes / Kemenkes: rekap wilayah per kode ICD (baca saja)
// =====================================================================
const TampilanWilayah = ({ user }) => {
  const { CSRFToken } = useCSRFTokenContext();
  const [token, setToken] = useState("");
  const [show, setShow] = useState(false);
  const [filter, setFilter] = useState(null); // { params, periode, bulan, tahun }
  const [label, setLabel] = useState([]);
  const [hasil, setHasil] = useState(null);
  const [memuat, setMemuat] = useState(false);
  const [pesan, setPesan] = useState("");
  const awal = awalBulan();
  const permintaan = useRef(null);

  const ambilToken = async () =>
    (
      await axios.get("/apisirs6v2/token", {
        headers: { "XSRF-TOKEN": CSRFToken },
      })
    ).data.accessToken;

  useEffect(() => {
    ambilToken()
      .then(setToken)
      .catch(() => {});
    return () => permintaan.current && permintaan.current.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const wilayah = useWilayahRS({ user, api: axios, token, aktif: !!token });

  const muat = async (f, page = 1, cari = "") => {
    if (permintaan.current) permintaan.current.abort();
    const c = new AbortController();
    permintaan.current = c;
    setMemuat(true);
    setPesan("");
    try {
      const r = await axios.get(URL_API, {
        headers: { Authorization: `Bearer ${await ambilToken()}` },
        params: {
          ...f.params,
          periode: f.periode,
          page,
          limit: PER_HALAMAN,
          cari,
        },
        signal: c.signal,
      });
      setHasil(r.data.data);
    } catch (e) {
      if (axios.isCancel(e)) return;
      setHasil(null);
      setPesan(pesanDari(e, "Data SATUSEHAT gagal dimuat."));
    } finally {
      if (permintaan.current === c) {
        permintaan.current = null;
        setMemuat(false);
      }
    }
  };

  const [cari, ubahCari, setCari] = useCariTertunda(
    (v) => filter && muat(filter, 1, v)
  );

  const terapkan = ({ rs, semuaWilayah, namaWilayah, bulan, tahun }) => {
    const f = {
      params: semuaWilayah || { rsId: rs.map((r) => r.id).join(";") },
      periode: `${tahun}-${bulan}`,
      bulan,
      tahun,
    };
    setFilter(f);
    setLabel([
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
    setCari("");
    muat(f, 1, "");
  };

  const rows = (hasil && hasil.rows) || [];
  const pagination = hasil && hasil.pagination;

  return (
    <div>
      <FilterRLModal
        show={show}
        onHide={() => setShow(false)}
        onApply={terapkan}
        judul="RL 5.1 Morbiditas Pasien Rawat Jalan — SATUSEHAT"
        user={user}
        w={wilayah}
        rumahSakitSendiri={null}
        maksPilih={MAKS_PILIH_RS}
        bulanAwal={filter ? filter.bulan : awal.getMonth() + 1}
        tahunAwal={filter ? filter.tahun : awal.getFullYear()}
      />

      <div className={bilah.alat}>
        <button
          type="button"
          className="btn"
          style={tombolFilter}
          onClick={() => setShow(true)}
        >
          Filter
        </button>
      </div>
      <div className="mt-2">
        <FilterSummary items={label} />
      </div>

      <div className={`${bilah.status} ${bilah.statusKosong}`}>
        <Database size={15} />
        <span>
          <strong>Rekap wilayah:</strong> jumlah per kode ICD dari data
          SATUSEHAT yang <strong>sudah disimpan</strong> oleh rumah sakit
          terpilih. Pilih satu rumah sakit di Filter untuk melihat data RS
          tersebut.
        </span>
      </div>

      {pesan && (
        <div className={`${bilah.info} ${bilah.peringatan}`} role="alert">
          <ExclamationCircle size={15} />
          <span>{pesan}</span>
        </div>
      )}

      {hasil && (
        <div className={`${tabel.stats} mt-2`}>
          <div className={tabel.stat}>
            <span className={tabel.statValue}>{fmt(hasil.rsDipilih)}</span>
            <span className={tabel.statLabel}>RS dipilih</span>
          </div>
          <div className={`${tabel.stat} ${tabel.statOk}`}>
            <CheckCircle size={16} />
            <span className={tabel.statValue}>{fmt(hasil.rsBerdata)}</span>
            <span className={tabel.statLabel}>sudah ada data SATUSEHAT</span>
          </div>
          <div className={`${tabel.stat} ${tabel.statWarn}`}>
            <ExclamationCircle size={16} />
            <span className={tabel.statValue}>
              {fmt(
                Math.max(0, (hasil.rsDipilih || 0) - (hasil.rsBerdata || 0))
              )}
            </span>
            <span className={tabel.statLabel}>belum ada data</span>
          </div>
        </div>
      )}
      {hasil && hasil.rsTanpaOrganisasi > 0 && (
        <div className={tabel.info}>
          {fmt(hasil.rsTanpaOrganisasi)} RS terpilih belum memiliki Organization
          ID SATUSEHAT.
        </div>
      )}

      {filter && (
        <div className={gaya41.alatTabel}>
          <input
            type="search"
            className={gaya41.cari}
            placeholder="Cari kode ICD atau nama diagnosis…"
            value={cari}
            onChange={(e) => ubahCari(e.target.value)}
            aria-label="Cari kode ICD atau diagnosis"
          />
        </div>
      )}

      <TabelRL51
        rows={rows}
        total={hasil && hasil.total}
        nomorAwal={pagination ? (pagination.page - 1) * pagination.limit : 0}
        denganRS
        memuat={memuat}
        pesanKosong={
          !hasil
            ? ""
            : cari
              ? `Tidak ada kode ICD yang cocok dengan "${cari}"`
              : "Belum ada data SATUSEHAT tersimpan untuk rumah sakit & periode ini"
        }
      />
      <Halaman
        pagination={pagination}
        memuat={memuat}
        ke={(page) => muat(filter, page, cari)}
      />
    </div>
  );
};

const TabSatuSehatRL51 = ({ user = {} }) =>
  bisaPilihBanyakRS(user) ? (
    <TampilanWilayah user={user} />
  ) : (
    <TampilanRS user={user} />
  );

export default TabSatuSehatRL51;
