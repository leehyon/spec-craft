import type { LoaderFunction, ActionFunction } from "@remix-run/node";
import { json } from "@remix-run/node";
import { useFetcher, useLoaderData, useLocation, useOutletContext } from "@remix-run/react";
import { requireProjectAccess, requireUserId } from "~/utils/auth.server";
import { db } from "~/utils/db.server";
import { Card } from "~/components/Card";
import { RequirementTable, type Row, type Column } from "~/components/RequirementTable";
import { claimSlot, releaseSlot } from "~/utils/idempotency.server";

type OutletCtx = { project: { id: string }; access: "owner" | "viewer" };

export const loader: LoaderFunction = async ({ request, params }) => {
  const { projectId } = params;
  if (!projectId) throw new Response("Not found", { status: 404 });
  const { project, access } = await requireProjectAccess(request, projectId, "read");
  const rows = await db.srsItem.findMany({ where: { projectId: project.id }, orderBy: { refId: "asc" } });
  const crsIdMap = new Map(rows.filter((r) => r.parentCrsId).map((r) => [r.parentCrsId!, r.parentCrsId!]));
  void crsIdMap; // placeholder — actual lookup below

  const parentIds = rows.map((r) => r.parentCrsId).filter((id): id is string => !!id);
  const parents = parentIds.length > 0
    ? await db.crsItem.findMany({ where: { id: { in: parentIds } }, select: { id: true, refId: true } })
    : [];
  const parentRefById = new Map(parents.map((p) => [p.id, p.refId]));

  const crs: Row[] = rows.map((r) => ({
    id: r.id,
    refId: r.refId,
    statement: r.statement,
    category: r.category,
    status: r.status,
    derived: r.derived,
    verificationMethod: r.verificationMethod,
    parentCrsRefId: r.parentCrsId ? parentRefById.get(r.parentCrsId) ?? "?" : "",
    rationale: r.rationale,
    issue: r.issue ?? "",
  }));

  return json({ srs: crs, canEdit: access === "owner" });
};

export const action: ActionFunction = async ({ request, params }) => {
  const { projectId } = params;
  if (!projectId) return json({ ok: false, error: "Not found" }, { status: 404 });
  const userId = await requireUserId(request);
  const { project } = await requireProjectAccess(request, projectId, "write");

  const form = await request.formData();
  const intent = form.get("_action");

  if (intent === "deriveSrs") {
    const slotKey = `user:${userId}:aspice-derive-srs`;
    if (!claimSlot(slotKey, 30_000)) {
      return json({ ok: false, error: "操作过于频繁，请稍候 30 秒后再试。" }, { status: 429 });
    } try {

    const baseUrl = new URL(request.url).origin;
    const resp = await fetch(`${baseUrl}/api/aspice/derive-srs`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: request.headers.get("Cookie") ?? "" },
      body: JSON.stringify({ projectId: project.id }),
    });
    const data = (await resp.json()) as { ok: boolean; items?: unknown[]; error?: string };
    if (!resp.ok || !data.ok) return json({ ok: false, error: data.error || "派生失败" }, { status: 500 });
    return json({ ok: true, inserted: data.items?.length ?? 0 });
    } finally {
      releaseSlot(slotKey);
    }
  }

  if (intent === "updateSrs") {
    const id = form.get("id");
    const field = form.get("field");
    const value = form.get("value");
    if (typeof id !== "string" || typeof field !== "string" || typeof value !== "string") {
      return json({ ok: false, error: "参数缺失" }, { status: 400 });
    }
    await db.srsItem.update({ where: { id }, data: { [field]: value } });
    return json({ ok: true });
  }

  return json({ ok: false, error: "未知操作" }, { status: 400 });
};

export default function SrsTab() {
  const { srs, canEdit } = useLoaderData<typeof loader>();
  const location = useLocation();
  const ctx = useOutletContext<OutletCtx>();

  const columns: Column[] = [
    { key: "category", label: "Category", width: "w-24" },
    { key: "derived", label: "Derived", width: "w-20" },
    { key: "verificationMethod", label: "Verify", width: "w-24", hideOnMobile: true },
    { key: "parentCrsRefId", label: "Parent CRS", width: "w-28", hideOnMobile: true },
  ];

  return (
    <Card title="系统需求 (SRS)" badge="System Requirements">
      <DeriveSrsButton canEdit={canEdit} projectId={ctx.project.id} />
      <div className="mt-6">
        <RequirementTable
          rows={srs}
          columns={columns}
          canEdit={canEdit}
          updateAction="updateSrs"
          updateActionUrl={location.pathname}
        />
      </div>
    </Card>
  );
}

function DeriveSrsButton({ canEdit, projectId }: { canEdit: boolean; projectId: string }) {
  const fetcher = useFetcher<{ ok: boolean; inserted?: number; error?: string }>();
  if (!canEdit) return null;
  return (
    <fetcher.Form method="post">
      <input type="hidden" name="_action" value="deriveSrs" />
      <input type="hidden" name="projectId" value={projectId} />
      <button
        type="submit"
        disabled={fetcher.state !== "idle"}
        className="text-xs font-mono uppercase tracking-wider px-3 py-1.5 rounded border border-clay bg-clay-light text-clay-dark hover:bg-clay/20 disabled:opacity-50"
        onClick={(e) => {
          if (!confirm("⚡ 从已 Accepted 的 CRS 自动派生 SRS？")) e.preventDefault();
        }}
      >
        {fetcher.state !== "idle" ? "派生中..." : "⚡ 从 CRS 派生 SRS"}
      </button>
      {fetcher.data?.ok && fetcher.data.inserted !== undefined && (
        <span className="ml-3 text-xs text-olive font-mono">✓ 新增 {fetcher.data.inserted} 条 SRS</span>
      )}
      {fetcher.data?.error && (
        <span className="ml-3 text-xs text-clay-dark font-mono">✕ {fetcher.data.error}</span>
      )}
    </fetcher.Form>
  );
}
