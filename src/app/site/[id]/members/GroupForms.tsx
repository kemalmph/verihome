"use client";

import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  createMemberGroup, updateMemberGroup, setMembersGroup, createGroupMemberships,
  renewGroupMemberships, setGroupMembershipsStatus, settleGroupMemberships,
  chargeGroupMembershipsToFolio, type MemberGroupRow,
} from "@/lib/actions/member-group-actions";
import type { PlanRow } from "@/lib/actions/membership-actions";
import { MEMBERSHIP_STATUS_LABEL, PAYMENT_STATUSES } from "@/lib/coworking/taxonomy";
import { flow } from "@/components/checkout/styles";
import { pill } from "@/components/brand/styles";
import { PaymentChannelSelect } from "@/components/forms/PaymentChannelSelect";
import type { PaymentChannelOption } from "@/lib/coworking/payment-channels";

const inputCls = flow.field;
const areaCls = flow.textarea;
const smallBtn =
  "inline-flex items-center justify-center rounded-full border border-line-strong bg-white px-3.5 py-1.5 " +
  "text-xs font-semibold text-ink-2 hover:bg-canvas disabled:opacity-50 disabled:pointer-events-none";

const rupiah = (n: number) => `Rp${Math.round(n).toLocaleString("id-ID")}`;
const tgl = (ymd: string) =>
  new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Jakarta" })
    .format(new Date(`${ymd}T00:00:00+07:00`));
const payLabel = (v: string) => PAYMENT_STATUSES.find((s) => s.value === v)?.label ?? v;

function Field({ label, hint, className = "", children }: {
  label: string; hint?: string; className?: string; children: React.ReactNode;
}) {
  return (
    <label className={`block ${className}`}>
      <span className={flow.label}>{label}</span>
      {children}
      {hint && <span className="block text-xs text-ink-3 mt-1">{hint}</span>}
    </label>
  );
}

function Note({ kind, text }: { kind: "error" | "ok" | "warn"; text: string }) {
  if (!text) return null;
  const cls = kind === "error"
    ? "text-red-700 bg-red-50 border-red-200"
    : kind === "warn" ? "text-amber-900 bg-amber-50 border-amber-200"
    : "text-success-ink bg-success-soft border-success-line";
  return <p role={kind === "error" ? "alert" : "status"} className={`mt-3 text-sm border rounded-xl px-3 py-2 ${cls}`}>{text}</p>;
}

// ─── Group details ──────────────────────────────────────────────────────────

function GroupFields({ group }: { group?: MemberGroupRow }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
      <Field label="Nama team / perusahaan">
        <input name="name" required defaultValue={group?.name} className={inputCls} placeholder="PT Kopi Nusantara" />
      </Field>
      <Field label="Nama di tagihan" hint="Kosongkan bila sama dengan nama team">
        <input name="billing_name" defaultValue={group?.billing_name ?? ""} className={inputCls} />
      </Field>
      <Field label="Kontak (PIC)">
        <input name="contact_name" defaultValue={group?.contact_name ?? ""} className={inputCls} />
      </Field>
      <Field label="Telepon PIC">
        <input name="contact_phone" defaultValue={group?.contact_phone ?? ""} className={inputCls} />
      </Field>
      <Field label="Email PIC">
        <input name="contact_email" type="email" defaultValue={group?.contact_email ?? ""} className={inputCls} />
      </Field>
      {group && (
        <Field label="Status team" hint="Diarsipkan: tidak bisa ditambah anggota atau dibuatkan membership">
          <select name="status" defaultValue={group.status} className={inputCls}>
            <option value="active">Aktif</option>
            <option value="archived">Diarsipkan</option>
          </select>
        </Field>
      )}
      <Field label="Catatan" className="sm:col-span-2">
        <textarea name="notes" rows={2} defaultValue={group?.notes ?? ""} className={areaCls} />
      </Field>
    </div>
  );
}

export function NewGroupForm({ siteId, base }: { siteId: string; base: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(""); setBusy(true);
    const res = await createMemberGroup(siteId, new FormData(e.currentTarget));
    setBusy(false);
    if ("error" in res) { setError(res.error ?? "Gagal menyimpan."); return; }
    router.push(`${base}/grup/${res.id}`);
  }

  if (!open) {
    return <button type="button" onClick={() => setOpen(true)} className={pill.primarySm}>Tambah team</button>;
  }
  return (
    <form onSubmit={onSubmit} className="bg-white border border-line rounded-3xl p-6 shadow-card">
      <h2 className="text-xl font-extrabold tracking-[-0.03em] text-ink mb-4">Team baru</h2>
      <GroupFields />
      <Note kind="error" text={error} />
      <div className="flex gap-3 mt-6">
        <button type="submit" disabled={busy} className={pill.primarySm}>{busy ? "Menyimpan…" : "Simpan team"}</button>
        <button type="button" onClick={() => { setOpen(false); setError(""); }} className={smallBtn}>Batal</button>
      </div>
    </form>
  );
}

export function EditGroupForm({ siteId, group }: { siteId: string; group: MemberGroupRow }) {
  const router = useRouter();
  const [msg, setMsg] = useState<{ kind: "error" | "ok"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [, startTransition] = useTransition();

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setMsg(null); setBusy(true);
    const res = await updateMemberGroup(siteId, group.id, new FormData(e.currentTarget));
    setBusy(false);
    if ("error" in res) { setMsg({ kind: "error", text: res.error ?? "Gagal menyimpan." }); return; }
    setMsg({ kind: "ok", text: "Tersimpan." });
    startTransition(() => router.refresh());
  }
  return (
    <form onSubmit={onSubmit}>
      <GroupFields group={group} />
      {msg && <Note kind={msg.kind} text={msg.text} />}
      <button type="submit" disabled={busy} className={`${pill.primarySm} mt-5`}>{busy ? "Menyimpan…" : "Simpan team"}</button>
    </form>
  );
}

// ─── Members of the group ───────────────────────────────────────────────────

export interface GroupMemberLine {
  id: string;
  name: string;
  email: string | null;
  active: boolean;
  /** Their latest membership billed to this group. */
  latest: { code: string; plan: string | null; starts_on: string; ends_on: string; status: string } | null;
}

function useSelection(all: string[]) {
  const [sel, setSel] = useState<Set<string>>(new Set());
  const toggle = (id: string) => setSel((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const allOn = all.length > 0 && all.every((id) => sel.has(id));
  const toggleAll = () => setSel(allOn ? new Set() : new Set(all));
  const clear = () => setSel(new Set());
  return { sel: [...sel].filter((id) => all.includes(id)), has: (id: string) => sel.has(id), toggle, toggleAll, allOn, clear };
}

export function GroupMembersPanel({ siteId, siteSlug, groupId, archived, canEdit, members, plans }: {
  siteId: string; siteSlug: string; groupId: string; archived: boolean;
  /** site.members */
  canEdit: boolean;
  members: GroupMemberLine[];
  plans: PlanRow[];
}) {
  const router = useRouter();
  const s = useSelection(members.map((m) => m.id));
  const [mode, setMode] = useState<"none" | "create">("none");
  const [msg, setMsg] = useState<{ kind: "error" | "ok" | "warn"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [, startTransition] = useTransition();
  const sellable = plans.filter((p) => p.status === "active");
  const done = () => { s.clear(); setMode("none"); startTransition(() => router.refresh()); };

  async function renew() {
    setMsg(null); setBusy(true);
    const res = await renewGroupMemberships(siteId, groupId, s.sel);
    setBusy(false);
    if ("error" in res) { setMsg({ kind: "error", text: res.error ?? "Gagal." }); return; }
    setMsg({ kind: res.skipped ? "warn" : "ok", text: `${res.created} membership perpanjangan dibuat (status Menunggu, belum lunas).${res.skipped ? ` ${res.skipped} dilewati karena periode berikutnya sudah ada.` : ""}` });
    done();
  }
  async function removeFromGroup() {
    if (!confirm(`Keluarkan ${s.sel.length} member dari team? Membership yang sudah ditagihkan ke team tidak berubah.`)) return;
    setMsg(null); setBusy(true);
    const res = await setMembersGroup(siteId, null, s.sel);
    setBusy(false);
    if ("error" in res) { setMsg({ kind: "error", text: res.error ?? "Gagal." }); return; }
    setMsg({ kind: "ok", text: `${res.moved} member dikeluarkan dari team.` });
    done();
  }
  async function createMany(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    for (const id of s.sel) fd.append("member_id", id);
    setMsg(null); setBusy(true);
    const res = await createGroupMemberships(siteId, groupId, fd);
    setBusy(false);
    if ("error" in res) { setMsg({ kind: "error", text: res.error ?? "Gagal." }); return; }
    setMsg({ kind: "ok", text: res.on_folio
      ? `${res.created} membership dibuat dan ditagihkan ke folio team (aktif; tiap bulan diposting saat dijalani).`
      : `${res.created} membership dibuat, ditagihkan ke team (belum lunas).` });
    done();
  }

  return (
    <section className="bg-white border border-line rounded-2xl shadow-card overflow-hidden mb-6" data-panel="group-members">
      <div className="px-5 py-3 bg-canvas flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-sm font-semibold text-ink">Anggota ({members.length})</h2>
        {canEdit && !archived && (
          <div className="flex flex-wrap gap-1.5">
            <span className="text-xs text-ink-3 self-center mr-1">{s.sel.length} dipilih</span>
            <button type="button" className={smallBtn} disabled={!s.sel.length || busy} onClick={() => setMode(mode === "create" ? "none" : "create")}>Buat membership</button>
            <button type="button" className={smallBtn} disabled={!s.sel.length || busy} onClick={renew}>Perpanjang</button>
            <button type="button" className={smallBtn} disabled={!s.sel.length || busy} onClick={removeFromGroup}>Keluarkan dari team</button>
          </div>
        )}
      </div>

      {msg && <div className="px-5"><Note kind={msg.kind} text={msg.text} /></div>}

      {mode === "create" && s.sel.length > 0 && (
        <form onSubmit={createMany} className="m-5 border border-line rounded-2xl p-5 bg-cream-2">
          <h3 className="text-base font-bold text-ink mb-1">Membership untuk {s.sel.length} member</h3>
          <p className="text-xs text-ink-3 mb-4">
            Satu membership per orang — kuota dan pemakaian tetap per orang — semuanya ditagihkan ke team
            dan dibuat sekaligus (semua atau tidak sama sekali). Belum lunas sampai dicatat bagian keuangan.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Paket" className="sm:col-span-2">
              <select name="plan_id" defaultValue={sellable[0]?.id ?? ""} className={inputCls}>
                <option value="">— tanpa paket —</option>
                {sellable.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} · {rupiah(p.price)}/{p.period === "yearly" ? "tahun" : "bulan"}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Mulai"><input type="date" name="starts_on" required className={inputCls} /></Field>
            <Field label="Selesai"><input type="date" name="ends_on" required className={inputCls} /></Field>
            <Field label="Harga per orang" hint="Kosongkan untuk memakai harga paket">
              <input name="price" type="number" min="0" className={inputCls} />
            </Field>
            <Field label="Status">
              <select name="status" defaultValue="pending" className={inputCls}>
                <option value="pending">Menunggu</option>
                <option value="active">Aktif</option>
              </select>
            </Field>
            <Field label="Pembayaran" className="sm:col-span-2"
              hint="Folio team: semua membership langsung aktif dan tiap bulannya masuk tagihan perusahaan (dicek ke batas kredit team).">
              <select name="folio" defaultValue="" className={inputCls}>
                <option value="">Bayar langsung (dicatat lunas oleh keuangan)</option>
                <option value="group">Tagihkan ke folio team (bayar belakangan)</option>
              </select>
            </Field>
            <Field label="Catatan" className="sm:col-span-2"><textarea name="notes" rows={2} className={areaCls} /></Field>
          </div>
          <div className="flex gap-3 mt-5">
            <button type="submit" disabled={busy} className={pill.primarySm}>{busy ? "Menyimpan…" : `Buat ${s.sel.length} membership`}</button>
            <button type="button" onClick={() => setMode("none")} className={smallBtn}>Batal</button>
          </div>
        </form>
      )}

      {members.length === 0 ? (
        <p className="px-5 py-8 text-center text-sm text-ink-3">Belum ada anggota. Tambahkan member di bawah.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-max text-sm">
            <thead className="text-left">
              <tr className="border-b border-line">
                {canEdit && !archived && (
                  <th className="px-4 py-3 w-10">
                    <input type="checkbox" aria-label="Pilih semua anggota" checked={s.allOn} onChange={s.toggleAll} className="accent-brand" />
                  </th>
                )}
                {["Member", "Membership team terakhir", "Periode", "Status"].map((h) => (
                  <th key={h} className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-ink-3">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {members.map((m) => (
                <tr key={m.id} className="border-b border-line last:border-0" data-group-member={m.email ?? m.name}>
                  {canEdit && !archived && (
                    <td className="px-4 py-3">
                      <input type="checkbox" aria-label={`Pilih ${m.name}`} checked={s.has(m.id)} onChange={() => s.toggle(m.id)} className="accent-brand" />
                    </td>
                  )}
                  <td className="px-4 py-3">
                    <Link href={`/site/${siteSlug}/members/${m.id}`} className="font-semibold text-ink hover:text-brand-ink hover:underline">{m.name}</Link>
                    <div className="text-xs text-ink-3">{m.email}{!m.active && " · nonaktif"}</div>
                  </td>
                  <td className="px-4 py-3 text-ink-2">
                    {m.latest ? <>{m.latest.plan ?? "Tanpa paket"}<div className="text-xs text-ink-3">{m.latest.code}</div></> : <span className="text-xs text-ink-3">Belum ada</span>}
                  </td>
                  <td className="px-4 py-3 text-ink-2 whitespace-nowrap">{m.latest ? `${tgl(m.latest.starts_on)} – ${tgl(m.latest.ends_on)}` : "—"}</td>
                  <td className="px-4 py-3 text-ink-2">{m.latest ? (MEMBERSHIP_STATUS_LABEL[m.latest.status] ?? m.latest.status) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

// ─── Adding members to the group ────────────────────────────────────────────

export function AddToGroupPanel({ siteId, groupId, candidates }: {
  siteId: string; groupId: string;
  /** Active members of this site not in any group. */
  candidates: { id: string; name: string; email: string | null }[];
}) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const shown = useMemo(() => {
    const n = q.trim().toLowerCase();
    return n ? candidates.filter((c) => `${c.name} ${c.email ?? ""}`.toLowerCase().includes(n)) : candidates;
  }, [candidates, q]);
  const s = useSelection(candidates.map((c) => c.id));
  const [msg, setMsg] = useState<{ kind: "error" | "ok"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [, startTransition] = useTransition();

  async function add() {
    setMsg(null); setBusy(true);
    const res = await setMembersGroup(siteId, groupId, s.sel);
    setBusy(false);
    if ("error" in res) { setMsg({ kind: "error", text: res.error ?? "Gagal." }); return; }
    setMsg({ kind: "ok", text: `${res.moved} member ditambahkan ke team.` });
    s.clear();
    startTransition(() => router.refresh());
  }

  return (
    <details className="bg-white border border-line rounded-2xl shadow-card overflow-hidden mb-6" data-panel="add-to-group">
      <summary className="px-5 py-3 bg-canvas text-sm font-semibold text-ink cursor-pointer">
        Tambah anggota ({candidates.length} member belum punya team)
      </summary>
      <div className="p-5">
        {candidates.length === 0 ? (
          <p className="text-sm text-ink-3">Semua member aktif sudah masuk team. Member baru ditambahkan dari tab Member.</p>
        ) : (
          <>
            <div className="flex flex-col sm:flex-row gap-3 mb-3">
              <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari nama atau email…"
                aria-label="Cari member untuk team" className={`${inputCls} h-10 sm:max-w-sm`} />
              <button type="button" onClick={add} disabled={!s.sel.length || busy} className={pill.primarySm}>
                {busy ? "Menambahkan…" : `Tambahkan ${s.sel.length || ""} ke team`.replace("  ", " ")}
              </button>
            </div>
            <ul className="max-h-72 overflow-y-auto divide-y divide-line border border-line rounded-xl">
              {shown.map((c) => (
                <li key={c.id}>
                  <label className="flex items-center gap-3 px-4 py-2.5 text-sm cursor-pointer hover:bg-cream-2">
                    <input type="checkbox" checked={s.has(c.id)} onChange={() => s.toggle(c.id)} className="accent-brand" />
                    <span className="font-medium text-ink">{c.name}</span>
                    <span className="text-xs text-ink-3 truncate">{c.email}</span>
                  </label>
                </li>
              ))}
            </ul>
          </>
        )}
        {msg && <Note kind={msg.kind} text={msg.text} />}
      </div>
    </details>
  );
}

// ─── Memberships billed to the group ────────────────────────────────────────

export interface GroupMembershipLine {
  id: string;
  code: string;
  holder: string;
  plan: string | null;
  starts_on: string;
  ends_on: string;
  price: number;
  status: string;
  payment_status: string;
  /** Already charged to a folio (paid through it, not marked paid here). */
  on_folio: boolean;  /** Unpaid, pending/active, not on a folio, priced: can go to the group folio. Computed on the server, so it holds when payment_status is hidden. */
  folio_chargeable: boolean;
}

export function GroupMembershipsPanel({ siteId, groupId, rows, canStatus, canBilling, channels = [] }: {
  siteId: string; groupId: string; rows: GroupMembershipLine[];
  /** The site's active payment channels, for marking them paid. */
  channels?: PaymentChannelOption[];
  /** site.members */
  canStatus: boolean;
  /** site.billing */
  canBilling: boolean;
}) {
  const router = useRouter();
  const s = useSelection(rows.map((r) => r.id));
  const [msg, setMsg] = useState<{ kind: "error" | "ok" | "warn"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [channelId, setChannelId] = useState(channels[0]?.id ?? "");
  const [, startTransition] = useTransition();
  const selected = rows.filter((r) => s.has(r.id));
  const selectedUnpaid = selected.filter((r) => r.payment_status !== "paid" && r.status !== "cancelled" && !r.on_folio);
  // Chargeable to the group folio: unpaid, not cancelled or expired, not there yet, with a price.
  const selectedForFolio = selected.filter((r) => r.folio_chargeable);
  const folioTotal = selectedForFolio.reduce((a, r) => a + r.price, 0);
  const total = selectedUnpaid.reduce((a, r) => a + r.price, 0);
  const canSelect = canStatus || canBilling;

  async function status(to: string) {
    if (to === "cancelled" && !confirm(`Batalkan ${s.sel.length} membership?`)) return;
    setMsg(null); setBusy(true);
    const res = await setGroupMembershipsStatus(siteId, groupId, s.sel, to);
    setBusy(false);
    if ("error" in res) { setMsg({ kind: "error", text: res.error ?? "Gagal." }); return; }
    setMsg({ kind: "ok", text: `${res.changed} membership → ${MEMBERSHIP_STATUS_LABEL[to]}.` });
    s.clear(); startTransition(() => router.refresh());
  }
  async function toFolio() {
    const skipped = selected.length - selectedForFolio.length;
    if (!confirm(`Tagihkan ${selectedForFolio.length} membership ke folio team? Semua langsung aktif; tiap bulannya menjadi tagihan perusahaan.${skipped ? ` ${skipped} yang lunas, dibatalkan, atau sudah di folio tidak ikut.` : ""}`)) return;
    setMsg(null); setBusy(true);
    const res = await chargeGroupMembershipsToFolio(siteId, groupId, selectedForFolio.map((r) => r.id));
    setBusy(false);
    if ("error" in res) { setMsg({ kind: "error", text: res.error ?? "Gagal." }); return; }
    setMsg({ kind: "ok", text: `${res.charged} membership ditagihkan ke folio team.` });
    s.clear(); startTransition(() => router.refresh());
  }
  async function settle() {
    if (!confirm(`Tandai lunas ${selectedUnpaid.length} membership senilai ${rupiah(total)}? Iurannya diposting ke buku besar dan tidak bisa dibatalkan dari sini.`)) return;
    setMsg(null); setBusy(true);
    const res = await settleGroupMemberships(siteId, groupId, selectedUnpaid.map((r) => r.id), channelId);
    setBusy(false);
    if ("error" in res) { setMsg({ kind: "error", text: res.error ?? "Gagal." }); return; }
    const parts = [`${res.settled} membership dilunasi.`];
    if (res.already.length) parts.push(`Sudah lunas sebelumnya: ${res.already.join(", ")}.`);
    if (res.failed.length) parts.push(`Gagal: ${res.failed.join("; ")}.`);
    setMsg({ kind: res.failed.length ? "warn" : "ok", text: parts.join(" ") });
    s.clear(); startTransition(() => router.refresh());
  }

  return (
    <section className="bg-white border border-line rounded-2xl shadow-card overflow-hidden mb-6" data-panel="group-memberships">
      <div className="px-5 py-3 bg-canvas flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-sm font-semibold text-ink">Membership ditagihkan ke team ({rows.length})</h2>
        {canSelect && rows.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            <span className="text-xs text-ink-3 self-center mr-1">{s.sel.length} dipilih</span>
            {canStatus && <button type="button" className={smallBtn} disabled={!s.sel.length || busy} onClick={() => status("active")}>Aktifkan</button>}
            {canStatus && <button type="button" className={smallBtn} disabled={!s.sel.length || busy} onClick={() => status("cancelled")}>Batalkan</button>}
            {canStatus && (
              <button type="button" className={smallBtn} disabled={!selectedForFolio.length || busy} onClick={toFolio}>
                Tagihkan ke folio team{selectedForFolio.length ? ` (${rupiah(folioTotal)})` : ""}
              </button>
            )}
            {canBilling && (
              <PaymentChannelSelect channels={channels} value={channelId} onChange={setChannelId} label={null} className="w-40" />
            )}
            {canBilling && (
              <button type="button" className={smallBtn} disabled={!selectedUnpaid.length || busy} onClick={settle}>
                Tandai lunas{selectedUnpaid.length ? ` (${rupiah(total)})` : ""}
              </button>
            )}
          </div>
        )}
      </div>
      {msg && <div className="px-5"><Note kind={msg.kind} text={msg.text} /></div>}
      {rows.length === 0 ? (
        <p className="px-5 py-8 text-center text-sm text-ink-3">Belum ada membership yang ditagihkan ke team ini.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-max text-sm">
            <thead className="text-left">
              <tr className="border-b border-line">
                {canSelect && (
                  <th className="px-4 py-3 w-10">
                    <input type="checkbox" aria-label="Pilih semua membership" checked={s.allOn} onChange={s.toggleAll} className="accent-brand" />
                  </th>
                )}
                {["Kode", "Member", "Paket", "Periode", "Harga", "Status", ...(canBilling ? ["Pembayaran"] : [])].map((h) => (
                  <th key={h} className={`px-4 py-3 text-xs font-semibold uppercase tracking-wide text-ink-3 ${h === "Harga" ? "text-right" : ""}`}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-b border-line last:border-0" data-group-membership={r.code}>
                  {canSelect && (
                    <td className="px-4 py-3">
                      <input type="checkbox" aria-label={`Pilih ${r.code}`} checked={s.has(r.id)} onChange={() => s.toggle(r.id)} className="accent-brand" />
                    </td>
                  )}
                  <td className="px-4 py-3 font-medium text-ink">{r.code}</td>
                  <td className="px-4 py-3 text-ink-2">{r.holder}</td>
                  <td className="px-4 py-3 text-ink-2">{r.plan ?? "—"}</td>
                  <td className="px-4 py-3 text-ink-2 whitespace-nowrap">{tgl(r.starts_on)} – {tgl(r.ends_on)}</td>
                  <td className="px-4 py-3 text-right tabular-nums whitespace-nowrap text-ink-2">{rupiah(r.price)}</td>
                  <td className="px-4 py-3 text-ink-2">
                    {MEMBERSHIP_STATUS_LABEL[r.status] ?? r.status}
                    {!canBilling && r.on_folio && <span className="ml-2 text-xs rounded-full bg-brand-soft text-brand-ink px-2 py-0.5 font-semibold" data-on-folio>Di folio</span>}
                  </td>
                  {canBilling && (
                    <td className={`px-4 py-3 ${r.payment_status === "paid" ? "text-success-ink font-semibold" : "text-ink-2"}`}>
                      {payLabel(r.payment_status)}
                      {r.on_folio && <span className="ml-2 text-xs rounded-full bg-brand-soft text-brand-ink px-2 py-0.5 font-semibold" data-on-folio>Di folio</span>}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
