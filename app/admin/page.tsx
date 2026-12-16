import type { Metadata } from "next";
import { Suspense } from "react";
import { AppHeader } from "@/components/app-header";
import { createClient, getCurrentProfile } from "@/lib/supabase/server";
import { formatDateTime } from "@/lib/league/time";
import { setMemberStatusAction, setSignupModeAction } from "./actions";

export const metadata: Metadata = { title: "Admin" };

type Account = {
  id: string;
  email_masked: string;
  display_name: string;
  avatar_url: string | null;
  status: "pending" | "blocked";
  created_at: string;
};
type Member = { id: string; display_name: string; username: string; role: "admin" | "player" };

export default function AdminPage() {
  return (
    <>
      <AppHeader />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-10">
        <h1 className="font-display text-3xl font-semibold tracking-tight">Admin</h1>
        <Suspense fallback={<div className="mt-8 h-64 rounded-2xl border border-line bg-surface" />}>
          <AdminBody />
        </Suspense>
      </main>
    </>
  );
}

async function AdminBody() {
  const me = await getCurrentProfile();
  if (me?.role !== "admin") return <p className="mt-6 text-muted">Halaman ini hanya untuk admin.</p>;

  const supabase = await createClient();
  const [{ data: mode }, { data: accounts }, { data: members }] = await Promise.all([
    supabase.rpc("get_signup_mode"),
    supabase.rpc("admin_list_accounts"),
    supabase.from("profiles").select("id, display_name, username, role").eq("status", "active").order("display_name"),
  ]);
  const list = (accounts ?? []) as Account[];
  const pending = list.filter((a) => a.status === "pending");
  const blocked = list.filter((a) => a.status === "blocked");

  return (
    <div className="mt-8 space-y-8">
      <section className="rounded-2xl border border-line bg-surface p-5">
        <h2 className="font-semibold">Pendaftaran akun baru</h2>
        <form action={setSignupModeAction} className="mt-3 grid gap-2 sm:grid-cols-2">
          <ModeButton value="invite" current={mode} title="Lewat undangan" desc="Akun baru aktif setelah membuka tautan tantangan / liga dari anggota." />
          <ModeButton value="open" current={mode} title="Terbuka untuk semua" desc="Semua akun Google langsung aktif. Akun yang menunggu bisa klik “Cek lagi”." />
        </form>
      </section>

      <section>
        <h2 className="font-semibold">Menunggu undangan ({pending.length})</h2>
        <AccountList items={pending} action="active" label="Aktifkan" empty="Tidak ada akun yang menunggu." />
      </section>

      <section>
        <h2 className="font-semibold">Anggota aktif ({members?.length ?? 0})</h2>
        <ul className="mt-3 divide-y divide-line rounded-2xl border border-line bg-surface">
          {((members ?? []) as Member[]).map((m) => (
            <li key={m.id} className="flex items-center gap-3 px-4 py-3">
              <div className="min-w-0 flex-1">
                <div className="truncate font-medium">{m.display_name}</div>
                <div className="text-xs text-muted">
                  @{m.username}
                  {m.role === "admin" && " · admin"}
                </div>
              </div>
              {m.role !== "admin" && <StatusButton id={m.id} status="blocked" label="Blokir" danger />}
            </li>
          ))}
        </ul>
      </section>

      {blocked.length > 0 && (
        <section>
          <h2 className="font-semibold">Diblokir ({blocked.length})</h2>
          <AccountList items={blocked} action="active" label="Buka blokir" empty="" />
        </section>
      )}
    </div>
  );
}

function ModeButton({ value, current, title, desc }: { value: string; current: unknown; title: string; desc: string }) {
  const active = current === value;
  return (
    <button
      name="mode"
      value={value}
      aria-pressed={active}
      className={`rounded-xl border p-3 text-left transition ${
        active ? "border-gold bg-gold/15" : "border-line bg-surface-2 hover:border-muted"
      }`}
    >
      <div className="font-medium">
        {active ? "● " : "○ "}
        {title}
      </div>
      <div className="mt-1 text-xs text-muted">{desc}</div>
    </button>
  );
}

function AccountList({ items, action, label, empty }: { items: Account[]; action: "active" | "blocked"; label: string; empty: string }) {
  if (items.length === 0) return empty ? <p className="mt-3 text-sm text-muted">{empty}</p> : null;
  return (
    <ul className="mt-3 divide-y divide-line rounded-2xl border border-line bg-surface">
      {items.map((a) => (
        <li key={a.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
          <div className="min-w-0 flex-1">
            <div className="truncate font-medium">{a.display_name}</div>
            <div className="text-xs text-muted">
              {a.email_masked} · daftar {formatDateTime(a.created_at)}
            </div>
          </div>
          <StatusButton id={a.id} status={action} label={label} />
          {a.status === "pending" && <StatusButton id={a.id} status="blocked" label="Blokir" danger />}
        </li>
      ))}
    </ul>
  );
}

function StatusButton({ id, status, label, danger }: { id: string; status: "active" | "blocked"; label: string; danger?: boolean }) {
  return (
    <form action={setMemberStatusAction}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="status" value={status} />
      <button
        className={`min-h-10 rounded-lg px-3 text-sm transition ${
          danger ? "text-muted hover:text-danger" : "bg-gold font-medium text-on-accent hover:bg-gold-strong"
        }`}
      >
        {label}
      </button>
    </form>
  );
}
