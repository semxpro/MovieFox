"use client";

import { useCallback, useEffect, useState } from "react";
import { Bell, Check, Loader2, Plus, Save, Trash2, X } from "lucide-react";
import { Badge, ConfirmDialog, Toast, useToast } from "@/components/admin/ui";
import { areaCls, btnGhost, btnPrimary, cardCls, fmtDate, inputCls, labelCls } from "@/components/admin/shared";
import type { Announcement } from "@/lib/types";

type Draft = {
  id?: string;
  title: string;
  body: string;
  kind: "banner" | "modal";
  cta_label: string;
  cta_url: string;
  active: boolean;
  starts_at: string;
  ends_at: string;
};

const emptyDraft = (): Draft => ({
  title: "",
  body: "",
  kind: "banner",
  cta_label: "",
  cta_url: "",
  active: true,
  starts_at: "",
  ends_at: "",
});

function toInput(iso: string | null) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function fromInput(value: string) {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

function statusOf(a: Announcement) {
  if (!a.active) return { tone: "neutral" as const, text: "Off" };
  const now = Date.now();
  if (a.starts_at && new Date(a.starts_at).getTime() > now) return { tone: "warn" as const, text: "Scheduled" };
  if (a.ends_at && new Date(a.ends_at).getTime() < now) return { tone: "danger" as const, text: "Expired" };
  return { tone: "success" as const, text: "Live" };
}

export default function AnnouncementsPanel() {
  const [items, setItems] = useState<Announcement[]>([]);
  const [loading, setLoading] = useState(true);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [toDelete, setToDelete] = useState<Announcement | null>(null);
  const [deleting, setDeleting] = useState(false);
  const { toast, show } = useToast();

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/announcements", { cache: "no-store" });
      if (res.ok) {
        const json = await res.json();
        setItems(json.announcements ?? []);
      }
    } catch {
      // ignore
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  function openEdit(a: Announcement) {
    setError("");
    setDraft({
      id: a.id,
      title: a.title,
      body: a.body,
      kind: a.kind,
      cta_label: a.cta_label ?? "",
      cta_url: a.cta_url ?? "",
      active: a.active,
      starts_at: toInput(a.starts_at),
      ends_at: toInput(a.ends_at),
    });
  }

  async function save() {
    if (!draft) return;
    if (!draft.title.trim()) return setError("Title is required.");
    setSaving(true);
    setError("");
    try {
      const res = await fetch("/api/admin/announcements", {
        method: draft.id ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          announcement: {
            ...(draft.id ? { id: draft.id } : {}),
            title: draft.title,
            body: draft.body,
            kind: draft.kind,
            cta_label: draft.cta_label || null,
            cta_url: draft.cta_url || null,
            active: draft.active,
            starts_at: fromInput(draft.starts_at),
            ends_at: fromInput(draft.ends_at),
          },
        }),
      });
      const json = await res.json();
      if (!res.ok) setError(json.error || "Could not save the announcement.");
      else {
        setDraft(null);
        show(draft.id ? "Announcement updated." : "Announcement created.");
        await load();
      }
    } catch {
      setError("Network error while saving.");
    }
    setSaving(false);
  }

  async function toggleActive(a: Announcement) {
    try {
      const res = await fetch("/api/admin/announcements", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ announcement: { ...a, active: !a.active } }),
      });
      if (res.ok) {
        setItems((prev) => prev.map((x) => (x.id === a.id ? { ...x, active: !a.active } : x)));
        show(a.active ? "Announcement turned off." : "Announcement turned on.");
      } else show("Could not update the announcement.", false);
    } catch {
      show("Network error.", false);
    }
  }

  async function doDelete() {
    if (!toDelete) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/admin/announcements?id=${encodeURIComponent(toDelete.id)}`, { method: "DELETE" });
      if (res.ok) {
        setItems((prev) => prev.filter((x) => x.id !== toDelete.id));
        show("Announcement deleted.");
      } else show("Could not delete the announcement.", false);
    } catch {
      show("Network error.", false);
    }
    setDeleting(false);
    setToDelete(null);
  }

  return (
    <div className="space-y-5 pb-28">
      <Toast toast={toast} />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-fox-400">Site</p>
          <h1 className="mt-1 font-display text-3xl font-extrabold tracking-tight">Announcements</h1>
          <p className="mt-1 text-sm text-white/45">Site-wide banners and pop-up modals. Schedule them with start and end times.</p>
        </div>
        <button
          type="button"
          onClick={() => {
            setError("");
            setDraft(emptyDraft());
          }}
          className={btnPrimary}
        >
          <Plus className="h-3.5 w-3.5" /> New announcement
        </button>
      </div>

      {draft && (
        <section className={`${cardCls} space-y-4 p-5`}>
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold">{draft.id ? "Edit announcement" : "New announcement"}</h2>
            <button type="button" onClick={() => setDraft(null)} aria-label="Close" className="rounded-lg p-1.5 text-white/50 hover:bg-white/10 hover:text-white">
              <X className="h-4 w-4" />
            </button>
          </div>
          {error && <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-sm font-semibold text-rose-300">{error}</p>}
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className={labelCls}>Title *</label>
              <input value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} className={inputCls} placeholder="New season is live!" />
            </div>
            <div className="sm:col-span-2">
              <label className={labelCls}>Message</label>
              <textarea value={draft.body} onChange={(e) => setDraft({ ...draft, body: e.target.value })} rows={3} className={areaCls} placeholder="Write a short message for viewers." />
            </div>
            <div>
              <label className={labelCls}>Display type</label>
              <select value={draft.kind} onChange={(e) => setDraft({ ...draft, kind: e.target.value as "banner" | "modal" })} className={inputCls}>
                <option value="banner">Top banner</option>
                <option value="modal">Pop-up modal</option>
              </select>
            </div>
            <div>
              <label className={labelCls}>Status</label>
              <button
                type="button"
                onClick={() => setDraft({ ...draft, active: !draft.active })}
                className={`inline-flex h-11 w-full items-center justify-between rounded-xl border px-3.5 text-sm font-bold ${
                  draft.active ? "border-fox-500/50 bg-fox-500/10 text-fox-300" : "border-white/10 bg-white/5 text-white/50"
                }`}
              >
                {draft.active ? "Active" : "Disabled"}
                {draft.active ? <Check className="h-4 w-4" /> : <X className="h-4 w-4" />}
              </button>
            </div>
            <div>
              <label className={labelCls}>Button label (optional)</label>
              <input value={draft.cta_label} onChange={(e) => setDraft({ ...draft, cta_label: e.target.value })} className={inputCls} placeholder="Watch now" />
            </div>
            <div>
              <label className={labelCls}>Button link (optional)</label>
              <input value={draft.cta_url} onChange={(e) => setDraft({ ...draft, cta_url: e.target.value })} className={inputCls} placeholder="/browse or https://…" />
            </div>
            <div>
              <label className={labelCls}>Start time (optional)</label>
              <input type="datetime-local" value={draft.starts_at} onChange={(e) => setDraft({ ...draft, starts_at: e.target.value })} className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>End time (optional)</label>
              <input type="datetime-local" value={draft.ends_at} onChange={(e) => setDraft({ ...draft, ends_at: e.target.value })} className={inputCls} />
            </div>
          </div>
          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" onClick={() => setDraft(null)} className={btnGhost}>
              Cancel
            </button>
            <button type="button" onClick={save} disabled={saving} className={btnPrimary}>
              {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />} Save announcement
            </button>
          </div>
        </section>
      )}

      {loading ? (
        <div className="skeleton h-24 rounded-3xl" />
      ) : items.length === 0 && !draft ? (
        <div className={`${cardCls} py-16 text-center`}>
          <Bell className="mx-auto h-8 w-8 text-white/25" />
          <p className="mt-3 font-display text-lg font-bold text-white/80">No announcements yet</p>
          <p className="mt-1 text-sm text-white/40">Create a banner or modal to share news with viewers.</p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {items.map((a) => {
            const st = statusOf(a);
            return (
              <div key={a.id} className={`${cardCls} flex flex-wrap items-start gap-3 p-4`}>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-semibold text-white/90">{a.title}</p>
                    <Badge tone={st.tone}>{st.text}</Badge>
                    <Badge tone="info">{a.kind}</Badge>
                  </div>
                  {a.body ? <p className="mt-1 line-clamp-2 text-xs text-white/50">{a.body}</p> : null}
                  <p className="mt-1.5 text-[11px] text-white/35">
                    {a.starts_at ? `From ${fmtDate(a.starts_at)}` : "Starts immediately"}
                    {a.ends_at ? ` · until ${fmtDate(a.ends_at)}` : ""}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <button type="button" onClick={() => void toggleActive(a)} className={btnGhost}>
                    {a.active ? "Turn off" : "Turn on"}
                  </button>
                  <button type="button" onClick={() => openEdit(a)} className={btnGhost}>
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => setToDelete(a)}
                    aria-label={`Delete ${a.title}`}
                    className="grid h-9 w-9 place-items-center rounded-xl border border-white/10 bg-white/5 text-white/50 hover:border-rose-400/40 hover:text-rose-300"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(toDelete)}
        title={`Delete “${toDelete?.title ?? ""}”?`}
        message="This announcement is removed from the site immediately. This cannot be undone."
        busy={deleting}
        onCancel={() => setToDelete(null)}
        onConfirm={() => void doDelete()}
      />
    </div>
  );
}
