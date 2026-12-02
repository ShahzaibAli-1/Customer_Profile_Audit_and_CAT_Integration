import { CheckCircle2, ChevronLeft, ChevronRight, Download, ListFilter, RefreshCw } from "lucide-react";
import { ReactNode, useEffect, useMemo, useState } from "react";
import { api, daysAgo, fmtDay, isoDay, Json } from "../api";
import { Badge, Empty, ErrorBox, Spinner, StatusBadge } from "./ui";

// The badge colours CAT uses for each status.
const STATUS_TONE: Record<string, string> = {
  approved: "green",
  gtg_pending: "green",
  drafter_ready: "blue",
  pending_manager_review: "blue",
  audit_review: "indigo",
  unresolved_ambiguities: "amber",
  rework: "amber",
  incomplete: "amber",
  rejected: "red",
  draft: "gray",
};

type Props = {
  opts: Json;
  options: ReactNode;
  busy: boolean;
  setBusy: (b: boolean) => void;
  auditKey: boolean;
  onJobStarted: (j: Json) => void;
};

/** "From CAT cases": pick cases from CAT's case list by status and date (page by page, like CAT's
 *  Previous / Next, or the latest N), then fetch their documents and CAT data from CAT and their
 *  calls, transcripts and audits from the Audit tool. */
export default function CatCasesPanel({ opts, options, busy, setBusy, auditKey, onJobStarted }: Props) {
  const [statuses, setStatuses] = useState<Json[]>([]);
  const [status, setStatus] = useState("approved");
  const [start, setStart] = useState(daysAgo(30));
  const [end, setEnd] = useState(isoDay(new Date()));
  const [n, setN] = useState(25);
  const [daysBefore, setDaysBefore] = useState(14);
  const [res, setRes] = useState<Json>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sel, setSel] = useState<Map<string, Json>>(new Map());
  const [hideHere, setHideHere] = useState(false);

  useEffect(() => {
    api.catStatuses().then(setStatuses).catch(() => {});
  }, []);

  const label = statuses.find((s) => s.key === status)?.label || (status ? status : "any status");
  const filters = { status, start, end };

  const load = async (p: { page?: number; limit?: number }) => {
    setLoading(true);
    setError(null);
    try {
      setRes(await api.catCases({ ...filters, ...p }));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const rows: Json[] = useMemo(() => {
    const cs: Json[] = res?.cases || [];
    return hideHere ? cs.filter((c) => !(c.local?.calls && c.local?.has_docs)) : cs;
  }, [res, hideHere]);

  const toggle = (r: Json) => {
    const m = new Map(sel);
    m.has(r.ref) ? m.delete(r.ref) : m.set(r.ref, r);
    setSel(m);
  };
  const allOnPage = rows.length > 0 && rows.every((r) => sel.has(r.ref));
  const togglePage = () => {
    const m = new Map(sel);
    rows.forEach((r) => (allOnPage ? m.delete(r.ref) : m.set(r.ref, r)));
    setSel(m);
  };

  const start_job = async (body: Json) => {
    setError(null);
    setBusy(true);
    try {
      onJobStarted(await api.fetchCatJob({ ...opts, days_before: daysBefore, ...body }));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const fetchSelected = () => start_job({ refs: [...sel.keys()], rows: [...sel.values()], status });
  const fetchLatest = () => start_job({ status, start, end, limit: n });

  return (
    <div className="space-y-3 mt-3">
      <ErrorBox error={error} />
      <div className="card p-4 space-y-3">
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-[200px]">
            <label className="label">Case status in CAT</label>
            <select className="input" value={status} onChange={(e) => { setStatus(e.target.value); setRes(null); }}>
              <option value="">All cases</option>
              {statuses.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
            </select>
          </div>
          <div>
            <label className="label">Created from</label>
            <input type="date" className="input" value={start} onChange={(e) => setStart(e.target.value)} />
          </div>
          <div>
            <label className="label">To</label>
            <input type="date" className="input" value={end} onChange={(e) => setEnd(e.target.value)} />
          </div>
          <div className="w-28">
            <label className="label">How many</label>
            <input type="number" min={1} max={500} className="input" value={n}
              onChange={(e) => setN(Math.max(1, Math.min(500, Number(e.target.value) || 1)))} />
          </div>
          <button className="btn-ghost" onClick={() => load({ page: 1 })} disabled={loading}>
            {loading && res?.mode !== "latest" ? <Spinner /> : <RefreshCw className="h-4 w-4" />} Show CAT's list
          </button>
          <button className="btn-ghost" onClick={() => load({ limit: n })} disabled={loading}>
            {loading && res?.mode !== "page" ? <Spinner /> : <ListFilter className="h-4 w-4" />} Find latest {n}
          </button>
        </div>
        <p className="text-xs text-slate-500">
          Newest first, as in CAT. "Show CAT's list" goes page by page (Previous / Next); "Find latest {n}" goes through as many pages
          as it takes. Leave the dates empty for any date.
          {status === "audit_review" && " CAT can't filter Audit Review Pending itself, so its pages are checked one by one here — a date range makes this much quicker."}
        </p>
      </div>

      {res && (
        <div className="card overflow-hidden">
          <div className="flex flex-wrap items-center gap-3 px-4 py-2.5 border-b border-slate-200 bg-slate-50">
            <span className="text-sm text-slate-600">
              {res.mode === "page"
                ? <>Page {res.page}{res.total_pages ? ` of ${res.total_pages}` : ""} · {rows.length} {label} case(s){res.total != null ? ` · ${res.total} in CAT` : ""}</>
                : <>Latest {res.cases.length} {label} case(s){res.total != null ? ` of ${res.total} in CAT` : ""} · {res.pages_scanned} page(s) read</>}
            </span>
            <label className="text-sm flex items-center gap-1.5 text-slate-600">
              <input type="checkbox" className="accent-indigo-600" checked={hideHere} onChange={(e) => setHideHere(e.target.checked)} />
              Hide already fetched
            </label>
            <div className="ml-auto flex items-center gap-2">
              <button className="btn-ghost" onClick={togglePage}>{allOnPage ? "Untick" : "Tick"} {res.mode === "page" ? "page" : "all"}</button>
              {sel.size > 0 && <button className="btn-ghost" onClick={() => setSel(new Map())}>Clear ({sel.size})</button>}
            </div>
          </div>
          {res.stopped_at_page_limit && (
            <div className="px-4 py-2 text-sm text-amber-700 bg-amber-50 border-b border-amber-200">
              Stopped after {res.pages_scanned} pages of CAT's list. Narrow the dates to look further back.
            </div>
          )}
          <div className="max-h-[480px] overflow-auto scroll-thin">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-white shadow-sm text-left text-xs uppercase text-slate-500">
                <tr>
                  <th className="p-2 w-8"></th>
                  <th className="p-2">Case</th>
                  <th className="p-2">Customer</th>
                  <th className="p-2">Status</th>
                  <th className="p-2">Created</th>
                  <th className="p-2">Run by / drafter</th>
                  <th className="p-2">Here</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.ref} onClick={() => toggle(r)}
                    className={`border-t border-slate-100 hover:bg-slate-50 cursor-pointer ${sel.has(r.ref) ? "bg-indigo-50/60" : ""}`}>
                    <td className="p-2"><input type="checkbox" className="accent-indigo-600" readOnly checked={sel.has(r.ref)} /></td>
                    <td className="p-2 font-mono">{r.ref}</td>
                    <td className="p-2">{r.name}{r.joint && <span className="text-xs text-slate-400 ml-1">(joint)</span>}</td>
                    <td className="p-2">
                      <Badge tone={STATUS_TONE[r.status] || "gray"}>{r.status_label || r.status}</Badge>
                      {r.open_flags ? <span className="text-xs text-amber-600 ml-1">{r.open_flags} flag(s)</span> : null}
                    </td>
                    <td className="p-2 text-slate-600">{fmtDay(r.created_at)}</td>
                    <td className="p-2 text-slate-600">{[r.run_by, r.drafter].filter(Boolean).join(" / ") || "—"}</td>
                    <td className="p-2">
                      <div className="flex gap-1 flex-wrap">
                        {r.local?.calls ? <Badge tone="green"><CheckCircle2 className="h-3 w-3 mr-0.5" />{r.local.calls} call(s)</Badge> : null}
                        {r.local?.has_cat && <Badge tone="blue">CAT</Badge>}
                        {r.local?.has_docs && <Badge tone="violet">{r.local.doc_files} docs</Badge>}
                        {r.local?.profile && r.local.profile !== "none" && <StatusBadge status={`Profile ${r.local.profile}`} />}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!rows.length && <Empty title={`No ${label} cases here`}>Try another status, a wider date range or the next page.</Empty>}
          </div>
          {res.mode === "page" && (
            <div className="flex items-center justify-end gap-2 px-4 py-2.5 border-t border-slate-200">
              <button className="btn-ghost" disabled={loading || !res.has_previous} onClick={() => load({ page: res.page - 1 })}>
                <ChevronLeft className="h-4 w-4" /> Previous
              </button>
              <button className="btn-ghost" disabled={loading || !res.has_next} onClick={() => load({ page: res.page + 1 })}>
                Next <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>
      )}

      <div className="card p-4 space-y-4">
        {options}
        <div className="max-w-xs">
          <label className="label">Look for calls from (days before the case was created)</label>
          <input type="number" min={0} max={90} className="input" value={daysBefore}
            onChange={(e) => setDaysBefore(Math.max(0, Math.min(90, Number(e.target.value) || 0)))} />
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button className="btn-primary" disabled={!sel.size || busy || !auditKey} onClick={fetchSelected}>
            {busy ? <Spinner /> : <Download className="h-4 w-4" />} Fetch ticked ({sel.size})
          </button>
          <button className="btn-primary" disabled={busy || !auditKey} onClick={fetchLatest}>
            {busy ? <Spinner /> : <Download className="h-4 w-4" />} Fetch latest {n} {label}{start || end ? ` (${start || "…"} → ${end || "today"})` : ""}
          </button>
          {!auditKey && <span className="text-sm text-rose-600">AUDIT_API_KEY missing in .env</span>}
        </div>
        <p className="text-xs text-slate-500">
          For each case: calls, transcripts and audits from the Audit tool (by case number), then the case data and the Document vault
          from CAT — with a 3–5 second pause between cases so CAT isn't asked back-to-back. Progress is in Jobs.
        </p>
      </div>
      {!res && !loading && (
        <div className="card">
          <Empty icon={<ListFilter className="h-10 w-10" />} title="Cases from CAT's case list">
            Pick a status (Approved, Drafter ready, Open flags, Audit Review Pending, Manager review…) and dates, then show the list or
            fetch the latest {n} straight away.
          </Empty>
        </div>
      )}
    </div>
  );
}
