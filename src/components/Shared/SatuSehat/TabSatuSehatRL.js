// Tab SATUSEHAT generik untuk halaman RL (dipakai mis. RL33/SATUSEHAT).
// Aturan sama dengan tab SATUSEHAT RL 3.2:
//   RS              : Filter (modal seperti tab SIRS) -> data tersimpan;
//                     Tarik dari SATUSEHAT -> pratinjau (perbedaan ditandai);
//                     Simpan (tanpa memanggil SATUSEHAT lagi, data bersegel) / Batal
//   Dinkes/Kemenkes : Filter multi-RS, kolom Nama RS, pagination per RS, baca saja
// Backend: services/SatuSehatRL.js (GET url, GET url/pratinjau, POST url).
//
// konfig = {
//   judul: "RL 3.3 Rawat Darurat",
//   url: "/apisirs6v2/rltigatitiktigasatusehat",
//   kolom: ["total_pasien_rujukan", ...],          // kunci kolom angka, urut
//   kepala: [ { label, colSpan } | { label, rowSpan: 2 } ... ], // baris judul 1
//   subKepala: ["Rujukan", "Non Rujukan", ...],     // baris judul 2 (untuk colSpan)
//   kunciBaris: (r) => `${r.kategori}|${r.jenis_pelayanan}`, // identitas baris
//   namaBaris: (r) => r.jenis_pelayanan,
//   labelJenis: "Jenis Pelayanan",                  // opsional: judul kolom nama baris
//   satuan: "jenis pelayanan",                      // opsional: satuan di teks ringkasan
//   ubahBaris: (r) => [..baris tampil..],           // opsional: 1 baris data -> beberapa
//                                                   // baris tampil (mis. RL 3.4)
//   tahunan: true,                                  // opsional: laporan tahunan (pilih tahun
//                                                   // saja; default tahun lalu, mis. RL 3.11)
//   kelompok: (r) => r.jenis_kegiatan,              // opsional: baris judul kelompok
//                                                   // setiap nilai berganti (mis. RL 3.6)
//   barisInduk: (r, semua) => bool,                 // opsional: baris induk (jumlah dari
//                                                   // rinciannya) tampil tebal & tidak ikut Total
//   desimal: ["rata_rata_..."],                     // opsional: kolom desimal yang boleh
//                                                   // kosong (null tampil "-", mis. RL 3.8)
//   tanpaTotal: ["rata_rata_..."],                  // opsional: kolom yang tidak dijumlah
//                                                   // di baris Total (mis. rata-rata)
//   lebarJenis: "75%", lebarKolom: "180px",         // opsional: lebar kolom nama baris
//                                                   // & tiap kolom angka
// }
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
import gaya from "./TabSatuSehatRL.module.css";
import FilterRLModal, { NAMA_BULAN } from "../FilterRLModal";
import FilterSummary from "../FilterSummary";
import useWilayahRS from "../useWilayahRS";
import { useCSRFTokenContext } from "../../Context/CSRFTokenContext";
import { bisaPilihBanyakRS } from "../../../utils/peran";

const RS_PER_HALAMAN = 10;
const MAKS_PILIH_RS = 100;
const angka = (v) => parseInt(v, 10) || 0;

// Nilai sel: kolom desimal (konfig.desimal) boleh kosong -> "-", selain itu bilangan bulat
const kolomDesimal = (konfig, k) => (konfig.desimal || []).includes(k);
const tampilNilai = (konfig, k, v) =>
  kolomDesimal(konfig, k)
    ? v === null || v === undefined || v === ""
      ? "-"
      : Number(v).toLocaleString("id-ID", { maximumFractionDigits: 2 })
    : angka(v);
const samaNilai = (konfig, k, a, b) =>
  kolomDesimal(konfig, k)
    ? (a == null && b == null) ||
      (a != null && b != null && Number(a) === Number(b))
    : angka(a) === angka(b);

const formatWaktu = (v, singkat) => {
  const d = new Date(v);
  return isNaN(d)
    ? ""
    : d.toLocaleString("id-ID", {
        day: "numeric",
        month: singkat ? "short" : "long",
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

const tombolFilter = {
  fontSize: "18px",
  backgroundColor: "#779D9E",
  color: "#FFFFFF",
};

// Baris data -> baris tampil (konfig.ubahBaris), info RS ikut dibawa
const keTampil = (konfig, rows) =>
  (rows || []).flatMap((r) =>
    (konfig.ubahBaris ? konfig.ubahBaris(r) : [r]).map((x) => ({
      rs_id: r.rs_id,
      nama_rs: r.nama_rs,
      organization_id: r.organization_id,
      disimpan: r.disimpan,
      ...x,
    }))
  );
const labelJenis = (konfig) => konfig.labelJenis || "Jenis Pelayanan";
const satuan = (konfig) => konfig.satuan || "jenis pelayanan";

// Teks periode untuk API & label: bulanan "2026-1" / "Januari 2026", tahunan "2025" / "Tahun 2025"
const periodeApi = (konfig, bulan, tahun) =>
  konfig.tahunan ? `${tahun}` : `${tahun}-${bulan}`;
const labelPeriodeDari = (konfig, bulan, tahun) =>
  konfig.tahunan ? `Tahun ${tahun}` : `${NAMA_BULAN[bulan - 1]} ${tahun}`;
// Default di modal filter: bulanan = bulan lalu, tahunan = tahun lalu
const tahunAwalDefault = (konfig, awal) =>
  konfig.tahunan ? new Date().getFullYear() - 1 : awal.getFullYear();

const bulanLalu = () =>
  new Date(new Date().getFullYear(), new Date().getMonth() - 1, 1);

// ---------- Kepala tabel bersama ----------
const KepalaTabel = ({ konfig, denganRS }) => {
  const adaSub = konfig.subKepala && konfig.subKepala.length > 0;
  const rs = adaSub ? 2 : 1;
  return (
    <thead className={tabel.thead}>
      <tr>
        <th className={`${gaya.kiri} ${gaya.no}`} rowSpan={rs}>
          No.
        </th>
        {denganRS && (
          <th className={`${gaya.kiri} ${gaya.rs}`} rowSpan={rs}>
            Nama RS
          </th>
        )}
        <th
          className={`${gaya.kiri} ${gaya.jenis}`}
          rowSpan={rs}
          style={konfig.lebarJenis ? { width: konfig.lebarJenis } : undefined}
        >
          {labelJenis(konfig)}
        </th>
        {konfig.kepala.map((h) => (
          <th
            key={h.label}
            colSpan={h.colSpan || 1}
            rowSpan={h.colSpan ? 1 : rs}
            style={
              konfig.lebarKolom && !h.colSpan
                ? { width: konfig.lebarKolom }
                : undefined
            }
          >
            {h.label}
          </th>
        ))}
      </tr>
      {adaSub && (
        <tr className={tabel["subheader-row"]}>
          {konfig.subKepala.map((label, i) => (
            <th key={`${label}-${i}`}>{label}</th>
          ))}
        </tr>
      )}
    </thead>
  );
};

// Baris judul kelompok (konfig.kelompok), muncul setiap nilai kelompok berganti
const awalKelompok = (konfig, baris, i) =>
  !!konfig.kelompok &&
  (i === 0 ||
    baris[i - 1].rs_id !== baris[i].rs_id ||
    konfig.kelompok(baris[i - 1]) !== konfig.kelompok(baris[i]));

const BarisKelompok = ({ label, kolom }) => (
  <tr className={gaya.barisKelompok}>
    <td colSpan={kolom}>
      <span className={gaya.labelKelompok}>{label || "Tanpa kelompok"}</span>
    </td>
  </tr>
);

const NamaBaris = ({ konfig, r }) =>
  konfig.namaBaris(r) || <span className={bilah.tanpaNama}>Tanpa nama</span>;

// =====================================================================
// Tampilan akun RS
// =====================================================================
const TampilanRS = ({ konfig, user }) => {
  const { CSRFToken } = useCSRFTokenContext();
  const [show, setShow] = useState(false);
  const [rumahSakit, setRumahSakit] = useState(null);
  const [orgId, setOrgId] = useState(""); // Organization ID SATUSEHAT RS (untuk dicek di Postman)
  const [periodeAktif, setPeriodeAktif] = useState(null);
  const [tersimpan, setTersimpan] = useState(null);
  const [pratinjau, setPratinjau] = useState(null);
  const [proses, setProses] = useState("");
  const [pesan, setPesan] = useState(null);
  const permintaan = useRef(null);
  const wilayah = useWilayahRS({ user, api: axios, token: "", aktif: false });
  const awal = bulanLalu();

  useEffect(() => () => permintaan.current && permintaan.current.abort(), []);

  const token = async () => {
    const r = await axios.get("/apisirs6v2/token", {
      headers: { "XSRF-TOKEN": CSRFToken },
    });
    return r.data.accessToken;
  };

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

  const tampilkan = async ({ bulan, tahun }) => {
    setShow(false);
    const c = mulai("tampil");
    try {
      const r = await axios.get(konfig.url, {
        headers: { Authorization: `Bearer ${await token()}` },
        params: { periode: periodeApi(konfig, bulan, tahun) },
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

  const tarik = async () => {
    if (!periodeAktif) return;
    const c = mulai("tarik");
    try {
      const r = await axios.get(`${konfig.url}/pratinjau`, {
        headers: { Authorization: `Bearer ${await token()}` },
        params: {
          periode: periodeApi(konfig, periodeAktif.bulan, periodeAktif.tahun),
        },
        signal: c.signal,
      });
      setPratinjau(r.data.data);
      if (r.data.data.organization_id) setOrgId(r.data.data.organization_id);
      if (r.data.data.tersimpan) setTersimpan(r.data.data.tersimpan);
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

  const simpan = async () => {
    if (!pratinjau || !periodeAktif) return;
    const c = mulai("simpan");
    try {
      const r = await axios.post(
        konfig.url,
        {
          periode: periodeApi(konfig, periodeAktif.bulan, periodeAktif.tahun),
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

  const modePratinjau = !!pratinjau;
  // baris tampil (sudah melalui konfig.ubahBaris); data asli tetap dipakai saat simpan
  const barisTersimpan = keTampil(konfig, tersimpan && tersimpan.rows);
  const baris = modePratinjau
    ? keTampil(konfig, pratinjau.rows)
    : barisTersimpan;
  const adaTersimpan = !!(tersimpan && tersimpan.rows.length);
  const lama = new Map(
    modePratinjau && adaTersimpan
      ? barisTersimpan.map((r) => [konfig.kunciBaris(r), r])
      : []
  );
  // nilai tersimpan (untuk ditampilkan) bila berbeda dengan pratinjau; undefined bila sama
  const nilaiLama = (r, k) => {
    if (!modePratinjau || !adaTersimpan) return undefined;
    const l = lama.get(konfig.kunciBaris(r));
    if (!l) return undefined;
    return samaNilai(konfig, k, l[k], r[k])
      ? undefined
      : tampilNilai(konfig, k, l[k]);
  };
  let jumlahBeda = 0;
  let barisBaru = 0;
  if (modePratinjau && adaTersimpan) {
    baris.forEach((r) => {
      if (!lama.has(konfig.kunciBaris(r))) barisBaru += 1;
      else
        konfig.kolom.forEach(
          (k) => nilaiLama(r, k) !== undefined && (jumlahBeda += 1)
        );
    });
  }
  const barisHilang =
    modePratinjau && adaTersimpan
      ? barisTersimpan.filter(
          (l) =>
            !baris.some((r) => konfig.kunciBaris(r) === konfig.kunciBaris(l))
        ).length
      : 0;
  const total = {};
  konfig.kolom.forEach((k) => {
    total[k] = baris
      .filter((r) => !(konfig.barisInduk && konfig.barisInduk(r, baris)))
      .reduce((s, r) => s + angka(r[k]), 0);
  });
  const labelPeriode = periodeAktif
    ? labelPeriodeDari(konfig, periodeAktif.bulan, periodeAktif.tahun)
    : "";
  const sibuk = !!proses;

  return (
    <div>
      <FilterRLModal
        show={show}
        onHide={() => setShow(false)}
        onApply={tampilkan}
        judul={`${konfig.judul} — SATUSEHAT`}
        user={user}
        w={wilayah}
        rumahSakitSendiri={rumahSakit}
        periodeTahunan={!!konfig.tahunan}
        bulanAwal={periodeAktif ? periodeAktif.bulan : awal.getMonth() + 1}
        tahunAwal={
          periodeAktif ? periodeAktif.tahun : tahunAwalDefault(konfig, awal)
        }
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
        {periodeAktif && !modePratinjau && (
          <button
            type="button"
            className={`${bilah.tombol} ${bilah.tombolSekunder}`}
            onClick={tarik}
            disabled={sibuk}
            title="Ambil data terbaru dari SATUSEHAT sebagai pratinjau (belum disimpan)"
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

      {periodeAktif && !modePratinjau && !sibuk && adaTersimpan && (
        <div className={bilah.status}>
          <Database size={15} />
          <span>
            Data tersimpan <strong>{labelPeriode}</strong> · disimpan{" "}
            {formatWaktu(tersimpan.disimpan)} · {barisTersimpan.length}{" "}
            {satuan(konfig)}
          </span>
        </div>
      )}

      {modePratinjau && (
        <div className={`${bilah.pratinjau} ${gaya.pratinjauBawah}`}>
          <div className={bilah.pratinjauTeks}>
            <ExclamationTriangle size={16} />
            <div>
              <strong>Pratinjau — data belum disimpan.</strong> Data SATUSEHAT{" "}
              {labelPeriode} · diambil {formatWaktu(pratinjau.diambil)} ·{" "}
              {baris.length} {satuan(konfig)}.
              <div className={bilah.ringkasBeda}>
                {!adaTersimpan
                  ? "Belum ada data tersimpan; seluruh data ini akan disimpan sebagai data baru."
                  : jumlahBeda || barisBaru || barisHilang
                    ? [
                        jumlahBeda ? `${jumlahBeda} angka berubah` : null,
                        barisBaru
                          ? `${barisBaru} ${satuan(konfig)} baru`
                          : null,
                        barisHilang
                          ? `${barisHilang} ${satuan(konfig)} tidak ada lagi`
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
          <div className={bilah.pratinjauAksi}>
            <button
              type="button"
              className={`${bilah.tombol} ${bilah.tombolBatal}`}
              onClick={() => {
                setPratinjau(null);
                setPesan(null);
              }}
              disabled={sibuk}
            >
              <XLg size={12} /> Batal
            </button>
            <button
              type="button"
              className={`${bilah.tombol} ${bilah.tombolSimpan}`}
              onClick={simpan}
              disabled={sibuk}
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

      <div
        className={`${tabel["table-container"]} ${sibuk ? tabel.memuat : ""} mt-2`}
        aria-busy={sibuk}
      >
        <table className={`${tabel.table} ${gaya.tabel}`}>
          <KepalaTabel konfig={konfig} denganRS={false} />
          <tbody>
            {periodeAktif && !sibuk && baris.length === 0 && (
              <tr>
                <td colSpan={2 + konfig.kolom.length} className={tabel.kosong}>
                  {modePratinjau
                    ? "SATUSEHAT tidak mengirim data untuk periode ini"
                    : "Belum ada data SATUSEHAT tersimpan untuk periode ini. Tekan Tarik dari SATUSEHAT untuk melihat pratinjau."}
                </td>
              </tr>
            )}
            {baris.map((r, i) => {
              const baru =
                modePratinjau &&
                adaTersimpan &&
                !lama.has(konfig.kunciBaris(r));
              return (
                <React.Fragment key={`${konfig.kunciBaris(r)}-${i}`}>
                  {awalKelompok(konfig, baris, i) && (
                    <BarisKelompok
                      label={konfig.kelompok(r)}
                      kolom={2 + konfig.kolom.length}
                    />
                  )}
                  <tr
                    className={
                      [
                        baru ? bilah.barisBaru : "",
                        konfig.barisInduk && konfig.barisInduk(r, baris)
                          ? gaya.barisInduk
                          : "",
                      ].join(" ") || undefined
                    }
                  >
                    <td className={`${gaya.kiri} ${gaya.no} ${tabel.angka}`}>
                      {i + 1}
                    </td>
                    <td className={`${gaya.kiri} ${gaya.jenis}`}>
                      <NamaBaris konfig={konfig} r={r} />
                      {baru && <span className={bilah.labelBaru}>baru</span>}
                    </td>
                    {konfig.kolom.map((k) => {
                      const lamaK = nilaiLama(r, k);
                      return (
                        <td
                          key={k}
                          className={`${tabel.angka} ${lamaK !== undefined ? bilah.selBerubah : ""}`}
                          title={
                            lamaK !== undefined
                              ? `Tersimpan: ${lamaK} → SATUSEHAT: ${tampilNilai(konfig, k, r[k])}`
                              : undefined
                          }
                        >
                          {lamaK !== undefined && (
                            <span className={bilah.nilaiLama}>{lamaK}</span>
                          )}
                          {tampilNilai(konfig, k, r[k])}
                        </td>
                      );
                    })}
                  </tr>
                </React.Fragment>
              );
            })}
            {baris.length > 0 && (
              <tr className={tabel["total-row"]}>
                <td className={`${gaya.kiri} ${gaya.no}`}></td>
                <td className={`${gaya.kiri} ${gaya.jenis}`}>Total</td>
                {konfig.kolom.map((k) => (
                  <td key={k} className={tabel.angka}>
                    {(konfig.tanpaTotal || []).includes(k) ? "" : total[k]}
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

// =====================================================================
// Tampilan Dinkes / Kemenkes (baca saja)
// =====================================================================
const TampilanWilayah = ({ konfig, user }) => {
  const { CSRFToken } = useCSRFTokenContext();
  const [token, setToken] = useState("");
  const [show, setShow] = useState(false);
  const [filterAktif, setFilterAktif] = useState(null);
  const [filterLabel, setFilterLabel] = useState([]);
  const [hasil, setHasil] = useState(null);
  const [memuat, setMemuat] = useState(false);
  const [pesan, setPesan] = useState("");
  const permintaan = useRef(null);
  const awal = bulanLalu();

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
      const r = await axios.get(konfig.url, {
        headers: { Authorization: `Bearer ${await ambilToken()}` },
        params: { ...params, periode, page, limit: RS_PER_HALAMAN },
        signal: c.signal,
      });
      setHasil(r.data.data);
    } catch (error) {
      if (axios.isCancel(error)) return;
      setHasil(null);
      setPesan(pesanDari(error, "Data SATUSEHAT gagal dimuat."));
    } finally {
      if (permintaan.current === c) {
        permintaan.current = null;
        setMemuat(false);
      }
    }
  };

  const terapkanFilter = ({ rs, semuaWilayah, namaWilayah, bulan, tahun }) => {
    const periode = periodeApi(konfig, bulan, tahun);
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
      { label: "Periode", value: labelPeriodeDari(konfig, bulan, tahun) },
    ]);
    setShow(false);
    setHasil(null);
    muat(params, periode, 1);
  };

  const baris = keTampil(konfig, hasil && hasil.rows);
  const pagination = hasil && hasil.pagination;
  const halaman = pagination ? pagination.page : 1;
  const totalHalaman = pagination ? pagination.totalHalaman : 0;
  const nomorAwalRS = (halaman - 1) * RS_PER_HALAMAN;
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
        judul={`${konfig.judul} — SATUSEHAT`}
        user={user}
        w={wilayah}
        rumahSakitSendiri={null}
        periodeTahunan={!!konfig.tahunan}
        maksPilih={MAKS_PILIH_RS}
        bulanAwal={filterAktif ? filterAktif.bulan : awal.getMonth() + 1}
        tahunAwal={
          filterAktif ? filterAktif.tahun : tahunAwalDefault(konfig, awal)
        }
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
        <FilterSummary items={filterLabel} />
      </div>

      <div className={`${bilah.status} ${bilah.statusKosong}`}>
        <Database size={15} />
        <span>
          Menampilkan data SATUSEHAT yang <strong>sudah disimpan</strong> oleh
          masing-masing rumah sakit. Penarikan data dari SATUSEHAT dilakukan
          oleh rumah sakit.
        </span>
      </div>

      {pesan && (
        <div className={`${bilah.info} ${bilah.peringatan}`} role="alert">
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

      <div
        className={`${tabel["table-container"]} ${memuat ? tabel.memuat : ""} mt-2`}
        aria-busy={memuat}
      >
        <table className={`${tabel.table} ${gaya.tabel} ${gaya.denganRS}`}>
          <KepalaTabel konfig={konfig} denganRS />
          <tbody>
            {!memuat && hasil && baris.length === 0 && (
              <tr>
                <td colSpan={3 + konfig.kolom.length} className={tabel.kosong}>
                  Belum ada data SATUSEHAT tersimpan untuk rumah sakit & periode
                  ini
                </td>
              </tr>
            )}
            {baris.map((r, i) => {
              const rsAwal = i === 0 || baris[i - 1].rs_id !== r.rs_id;
              return (
                <React.Fragment key={`${r.rs_id}-${konfig.kunciBaris(r)}-${i}`}>
                  {awalKelompok(konfig, baris, i) && (
                    <BarisKelompok
                      label={konfig.kelompok(r)}
                      kolom={3 + konfig.kolom.length}
                    />
                  )}
                  <tr
                    className={
                      [
                        rsAwal && i > 0 ? tabel["rs-awal"] : "",
                        konfig.barisInduk && konfig.barisInduk(r, baris)
                          ? gaya.barisInduk
                          : "",
                      ].join(" ") || undefined
                    }
                  >
                    <td className={`${gaya.kiri} ${gaya.no} ${tabel.angka}`}>
                      {i + 1}
                    </td>
                    <td
                      className={`${gaya.kiri} ${gaya.rs} ${tabel["nama-rs"]}`}
                    >
                      {r.nama_rs || "Rumah sakit"}
                      <small>
                        {r.rs_id}
                        {r.organization_id ? ` · Org ${r.organization_id}` : ""}
                        {rsAwal && disimpanRS.get(r.rs_id)
                          ? ` · disimpan ${formatWaktu(disimpanRS.get(r.rs_id), true)}`
                          : ""}
                      </small>
                    </td>
                    <td className={`${gaya.kiri} ${gaya.jenis}`}>
                      <NamaBaris konfig={konfig} r={r} />
                    </td>
                    {konfig.kolom.map((k) => (
                      <td key={k} className={tabel.angka}>
                        {tampilNilai(konfig, k, r[k])}
                      </td>
                    ))}
                  </tr>
                </React.Fragment>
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

// Pilih tampilan sesuai peran (aturan sama dengan tab SIRS)
const TabSatuSehatRL = ({ konfig, user = {} }) =>
  bisaPilihBanyakRS(user) ? (
    <TampilanWilayah konfig={konfig} user={user} />
  ) : (
    <TampilanRS konfig={konfig} user={user} />
  );

export default TabSatuSehatRL;
