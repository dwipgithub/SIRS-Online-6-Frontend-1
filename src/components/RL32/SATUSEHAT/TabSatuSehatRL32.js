// Tab SATUSEHAT RL 3.2 (akun RS). Dipanggil dari ../RL32.js (sudah dibungkus card).
//   Tampilkan             : data TERSIMPAN di database (GET rltigatitikduasatusehat)
//   Tarik dari SATUSEHAT  : PRATINJAU data terbaru, belum disimpan (GET .../pratinjau);
//                           angka yang berbeda dari data tersimpan ditandai
//   Simpan / Batal        : simpan pratinjau (POST, tanpa memanggil SATUSEHAT lagi;
//                           keaslian data dijamin segel dari server) / buang pratinjau
// Kode SNOMED tidak ditampilkan; nama jenis pelayanan apa adanya dari SATUSEHAT.
import React, { useEffect, useRef, useState } from "react";
import axios from "axios";
import {
  ArrowClockwise,
  CloudDownload,
  Database,
  ExclamationTriangle,
  CheckCircle,
  Save,
  XLg,
} from "react-bootstrap-icons";
import tabel from "../Manual/RL32Manual.module.css";
import style from "./TabSatuSehatRL32.module.css";
import gaya from "../../Shared/SatuSehat/TabSatuSehatRL.module.css";
import { useCSRFTokenContext } from "../../Context/CSRFTokenContext";
import { bisaPilihBanyakRS } from "../../../utils/peran";
import FilterRLModal from "../../Shared/FilterRLModal";
import FilterSummary from "../../Shared/FilterSummary";
import useWilayahRS from "../../Shared/useWilayahRS";
import TabSatuSehatWilayahRL32 from "./TabSatuSehatWilayahRL32";

const NAMA_BULAN = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];
const URL_API = "/apisirs6v2/rltigatitikduasatusehat";

const angka = (v) => parseInt(v, 10) || 0;

// Kolom angka, urutan sama dengan tab SIRS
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
        month: "long",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
};

const pesanDari = (error, cadangan) =>
  (error &&
    error.response &&
    error.response.data &&
    error.response.data.message) ||
  cadangan;

// Tampilan akun RS: Filter (modal seperti tab SIRS) / Tarik (pratinjau) / Simpan / Batal
const TampilanRS = ({ user }) => {
  const { CSRFToken } = useCSRFTokenContext();
  const [show, setShow] = useState(false); // modal filter
  const [rumahSakit, setRumahSakit] = useState(null); // profil RS sendiri (kartu di modal)
  const [orgId, setOrgId] = useState(""); // Organization ID SATUSEHAT RS (untuk dicek di Postman)
  const [periodeAktif, setPeriodeAktif] = useState(null); // { bulan, tahun } yang sedang ditampilkan
  const [tersimpan, setTersimpan] = useState(null); // { rows, disimpan }
  const [pratinjau, setPratinjau] = useState(null); // { rows, diambil, segel, ... }
  const [proses, setProses] = useState(""); // "" | "tampil" | "tarik" | "simpan"
  const [pesan, setPesan] = useState(null); // { jenis: "gagal"|"sukses", teks }
  const permintaan = useRef(null);

  useEffect(() => () => permintaan.current && permintaan.current.abort(), []);

  // Modal filter memerlukan objek wilayah; untuk RS tidak aktif (RS sendiri saja)
  const wilayah = useWilayahRS({ user, api: axios, token: "", aktif: false });
  // Default periode di modal: bulan lalu (sama dengan tab SIRS)
  const awal = new Date(new Date().getFullYear(), new Date().getMonth() - 1, 1);

  const token = async () => {
    const r = await axios.get("/apisirs6v2/token", {
      headers: { "XSRF-TOKEN": CSRFToken },
    });
    return r.data.accessToken;
  };

  const mulai = (jenis) => {
    if (permintaan.current) permintaan.current.abort();
    const c = new AbortController();
    permintaan.current = c;
    setProses(jenis);
    setPesan(null);
    return c;
  };
  const selesai = (c) => {
    if (permintaan.current === c) {
      permintaan.current = null;
      setProses("");
    }
  };

  // Profil RS sendiri untuk kartu RS di modal filter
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user && user.satKerId]);

  // Terapkan filter: tampilkan data tersimpan di database untuk periode terpilih
  const tampilkan = async ({ bulan, tahun }) => {
    setShow(false);
    const c = mulai("tampil");
    try {
      const r = await axios.get(URL_API, {
        headers: { Authorization: `Bearer ${await token()}` },
        params: { periode: `${tahun}-${bulan}` },
        signal: c.signal,
      });
      setTersimpan({
        rows: r.data.data.rows || [],
        disimpan: r.data.data.disimpan,
      });
      setOrgId(r.data.data.organization_id || "");
      setPratinjau(null);
      setPeriodeAktif({ bulan, tahun });
    } catch (error) {
      if (axios.isCancel(error)) return;
      setTersimpan(null);
      setPratinjau(null);
      setPeriodeAktif(null);
      setPesan({
        jenis: "gagal",
        teks: pesanDari(error, "Data tersimpan gagal dimuat."),
      });
    } finally {
      selesai(c);
    }
  };

  // Tarik dari SATUSEHAT: pratinjau (belum disimpan)
  const tarik = async () => {
    if (!periodeAktif) return;
    const c = mulai("tarik");
    try {
      const r = await axios.get(`${URL_API}/pratinjau`, {
        headers: { Authorization: `Bearer ${await token()}` },
        params: { periode: `${periodeAktif.tahun}-${periodeAktif.bulan}` },
        signal: c.signal,
      });
      const d = r.data.data;
      setPratinjau(d);
      if (d.organization_id) setOrgId(d.organization_id);
      if (d.tersimpan) setTersimpan(d.tersimpan);
    } catch (error) {
      if (axios.isCancel(error)) return;
      setPesan({
        jenis: "gagal",
        teks: pesanDari(error, "Data SATUSEHAT gagal ditarik."),
      });
    } finally {
      selesai(c);
    }
  };

  // Simpan pratinjau (tanpa memanggil SATUSEHAT lagi)
  const simpan = async () => {
    if (!pratinjau || !periodeAktif) return;
    const c = mulai("simpan");
    try {
      const r = await axios.post(
        URL_API,
        {
          periode: `${periodeAktif.tahun}-${periodeAktif.bulan}`,
          diambil: pratinjau.diambil,
          segel: pratinjau.segel,
          rows: pratinjau.rows,
        },
        {
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${await token()}`,
            "XSRF-TOKEN": CSRFToken,
          },
          signal: c.signal,
        }
      );
      setTersimpan({
        rows: r.data.data.rows || [],
        disimpan: r.data.data.disimpan,
      });
      setPratinjau(null);
      setPesan({ jenis: "sukses", teks: "Data SATUSEHAT berhasil disimpan." });
    } catch (error) {
      if (axios.isCancel(error)) return;
      setPesan({
        jenis: "gagal",
        teks: pesanDari(error, "Data gagal disimpan."),
      });
    } finally {
      selesai(c);
    }
  };

  const batal = () => {
    setPratinjau(null);
    setPesan(null);
  };

  // ---- data yang ditampilkan ----
  const modePratinjau = !!pratinjau;
  const baris = modePratinjau
    ? pratinjau.rows
    : (tersimpan && tersimpan.rows) || [];
  const adaTersimpan = !!(tersimpan && tersimpan.rows.length);

  // Pembanding: nilai tersimpan per kode (hanya saat pratinjau & ada data tersimpan)
  const lama = new Map(
    modePratinjau && adaTersimpan ? tersimpan.rows.map((r) => [r.code, r]) : []
  );
  const beda = (r, k) => {
    if (!modePratinjau || !adaTersimpan) return null;
    const l = lama.get(r.code);
    if (!l) return "baru";
    return angka(l[k]) !== angka(r[k]) ? angka(l[k]) : null;
  };
  let jumlahBeda = 0;
  let barisBaru = 0;
  if (modePratinjau && adaTersimpan) {
    baris.forEach((r) => {
      if (!lama.has(r.code)) barisBaru += 1;
      else KOLOM.forEach((k) => beda(r, k) !== null && (jumlahBeda += 1));
    });
  }
  const barisHilang =
    modePratinjau && adaTersimpan
      ? tersimpan.rows.filter((l) => !baris.some((r) => r.code === l.code))
          .length
      : 0;

  const total = {};
  KOLOM.forEach((k) => {
    total[k] = baris.reduce((s, r) => s + angka(r[k]), 0);
  });
  const selKiri = (n) => `${tabel["sticky-column"]} ${tabel[`sticky-${n}`]}`;
  const labelPeriode = periodeAktif
    ? `${NAMA_BULAN[periodeAktif.bulan - 1]} ${periodeAktif.tahun}`
    : "";
  const sibuk = !!proses;

  return (
    <div>
      <FilterRLModal
        show={show}
        onHide={() => setShow(false)}
        onApply={tampilkan}
        judul="RL 3.2 Rawat Inap — SATUSEHAT"
        user={user}
        w={wilayah}
        rumahSakitSendiri={rumahSakit}
        bulanAwal={periodeAktif ? periodeAktif.bulan : awal.getMonth() + 1}
        tahunAwal={periodeAktif ? periodeAktif.tahun : awal.getFullYear()}
      />

      {/* ---- Filter & tarik ---- */}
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
          disabled={sibuk}
        >
          {proses === "tampil" ? "Memuat…" : "Filter"}
        </button>
        {periodeAktif && !modePratinjau && (
          <button
            type="button"
            className={`${style.tombol} ${style.tombolSekunder}`}
            onClick={tarik}
            disabled={sibuk}
            title="Ambil data terbaru dari SATUSEHAT sebagai pratinjau (belum disimpan)"
          >
            {proses === "tarik" ? (
              <ArrowClockwise size={14} className={style.putar} />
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

      {periodeAktif && (
        <div className="mt-2">
          <FilterSummary
            items={[
              {
                label: "Rumah Sakit",
                value: rumahSakit ? rumahSakit.nama : "-",
              },
              { label: "Organization ID", value: orgId || "-" },
              { label: "Periode", value: labelPeriode },
            ]}
          />
        </div>
      )}

      {/* ---- Pesan ---- */}
      {pesan && (
        <div
          className={`${style.info} ${pesan.jenis === "gagal" ? style.peringatan : ""}`}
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

      {/* ---- Status data tersimpan ---- */}
      {periodeAktif && !modePratinjau && !sibuk && adaTersimpan && (
        <div className={style.status}>
          <Database size={15} />
          <span>
            Data tersimpan <strong>{labelPeriode}</strong> · disimpan{" "}
            {formatWaktu(tersimpan.disimpan)} · {tersimpan.rows.length} jenis
            pelayanan
          </span>
        </div>
      )}

      {modePratinjau && (
        <div className={`${style.pratinjau} ${gaya.pratinjauBawah}`}>
          <div className={style.pratinjauTeks}>
            <ExclamationTriangle size={16} />
            <div>
              <strong>Pratinjau — data belum disimpan.</strong> Data SATUSEHAT{" "}
              {labelPeriode} · diambil {formatWaktu(pratinjau.diambil)} ·{" "}
              {pratinjau.rows.length} jenis pelayanan.
              <div className={style.ringkasBeda}>
                {!adaTersimpan
                  ? "Belum ada data tersimpan; seluruh data ini akan disimpan sebagai data baru."
                  : jumlahBeda || barisBaru || barisHilang
                    ? [
                        jumlahBeda ? `${jumlahBeda} angka berubah` : null,
                        barisBaru ? `${barisBaru} jenis pelayanan baru` : null,
                        barisHilang
                          ? `${barisHilang} jenis pelayanan tidak ada lagi`
                          : null,
                      ]
                        .filter(Boolean)
                        .join(" · ") +
                      " dibanding data tersimpan (ditandai di tabel)."
                    : "Sama persis dengan data tersimpan."}{" "}
                Pratinjau berlaku {pratinjau.berlaku_menit || 30} menit.
              </div>
            </div>
          </div>
          <div className={style.pratinjauAksi}>
            <button
              type="button"
              className={`${style.tombol} ${style.tombolBatal}`}
              onClick={batal}
              disabled={sibuk}
            >
              <XLg size={12} /> Batal
            </button>
            <button
              type="button"
              className={`${style.tombol} ${style.tombolSimpan}`}
              onClick={simpan}
              disabled={sibuk}
            >
              {proses === "simpan" ? (
                <ArrowClockwise size={14} className={style.putar} />
              ) : (
                <Save size={14} />
              )}
              {proses === "simpan" ? "Menyimpan…" : "Simpan"}
            </button>
          </div>
        </div>
      )}

      {/* ---- Tabel (selalu tampil, seperti tab SIRS) ---- */}
      <div
        className={`${tabel["table-container"]} ${sibuk ? tabel.memuat : ""} mt-2`}
        aria-busy={sibuk}
      >
        <table className={tabel.table}>
          <thead className={tabel.thead}>
            <tr>
              <th
                className={`${tabel["sticky-header"]} ${tabel["sticky-1"]}`}
                rowSpan="2"
                style={{ width: "3%" }}
              >
                No.
              </th>
              {/* lebar 14% = kolom 2+3 tab SIRS, agar offset sticky-2 tetap pas */}
              <th
                className={`${tabel["sticky-header"]} ${tabel["sticky-2"]}`}
                rowSpan="2"
                style={{ width: "14%" }}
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
            {periodeAktif && !sibuk && baris.length === 0 && (
              <tr>
                <td colSpan={2 + KOLOM.length} className={tabel.kosong}>
                  {modePratinjau
                    ? "SATUSEHAT tidak mengirim data untuk periode ini"
                    : "Belum ada data SATUSEHAT tersimpan untuk periode ini. Tekan Tarik dari SATUSEHAT untuk melihat pratinjau."}
                </td>
              </tr>
            )}
            {baris.map((r, i) => {
              const baru = modePratinjau && adaTersimpan && !lama.has(r.code);
              return (
                <tr
                  key={`${r.code}-${i}`}
                  className={baru ? style.barisBaru : undefined}
                >
                  <td className={`${selKiri(1)} ${tabel.angka}`}>{i + 1}</td>
                  <td className={selKiri(2)}>
                    {r.jenis_pelayanan || (
                      <span className={style.tanpaNama}>Tanpa nama</span>
                    )}
                    {baru && <span className={style.labelBaru}>baru</span>}
                  </td>
                  {KOLOM.map((k) => {
                    const nilaiLama = beda(r, k);
                    const berubah = nilaiLama !== null && nilaiLama !== "baru";
                    return (
                      <td
                        key={k}
                        className={`${tabel.angka} ${berubah ? style.selBerubah : ""}`}
                        title={
                          berubah
                            ? `Tersimpan: ${nilaiLama} → SATUSEHAT: ${angka(r[k])}`
                            : undefined
                        }
                      >
                        {berubah && (
                          <span className={style.nilaiLama}>{nilaiLama}</span>
                        )}
                        {angka(r[k])}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
            {baris.length > 0 && (
              <tr className={tabel["total-row"]}>
                <td className={selKiri(1)}></td>
                <td className={selKiri(2)}>Total</td>
                {KOLOM.map((k) => (
                  <td key={k} className={tabel.angka}>
                    {total[k]}
                  </td>
                ))}
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};

// Pilih tampilan sesuai peran (aturan sama dengan tab SIRS):
//   RS              -> data RS sendiri, bisa tarik & simpan
//   Dinkes/Kemenkes -> banyak RS di wilayahnya, hanya membaca data tersimpan
const TabSatuSehatRL32 = ({ user = {} }) =>
  bisaPilihBanyakRS(user) ? (
    <TabSatuSehatWilayahRL32 user={user} />
  ) : (
    <TampilanRS user={user} />
  );

export default TabSatuSehatRL32;
