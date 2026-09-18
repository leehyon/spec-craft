import type { LoaderFunction, ActionFunction } from "@remix-run/node";
import { json } from "@remix-run/node";
import { useLoaderData, useOutletContext } from "@remix-run/react";
import { requireProjectAccess } from "~/utils/auth.server";
import { db } from "~/utils/db.server";
import { Card } from "~/components/Card";
import clsx from "clsx";

type OutletCtx = { project: { id: string }; access: "owner" | "viewer" };

export const loader: LoaderFunction = async ({ request, params }) => {
  const { projectId } = params;
  if (!projectId) throw new Response("Not found", { status: 404 });
  const { project, access } = await requireProjectAccess(request, projectId, "read");
  const issues = await db.openIssue.findMany({
    where: { projectId: project.id },
    orderBy: { refId: "asc" },
  });
  return json({ issues, canEdit: access === "owner" });
};

export const action: ActionFunction = async ({ request, params }) => {
  const { projectId } = params;
  if (!projectId) return json({ ok: false, error: "Not found" }, { status: 404 });
  const { project } = await requireProjectAccess(request, projectId, "write");

  const form = await request.formData();
  const intent = form.get("_action");

  if (intent === "resolveIssue") {
    const id = form.get("id");
    if (typeof id !== "string") return json({ ok: false, error: "missing id" }, { status: 400 });
    await db.openIssue.update({ where: { id }, data: { status: "Resolved" } });
    return json({ ok: true });
  }

  if (intent === "reopenIssue") {
    const id = form.get("id");
    if (typeof id !== "string") return json({ ok: false, error: "missing id" }, { status: 400 });
    await db.openIssue.update({ where: { id }, data: { status: "Open" } });
    return json({ ok: true });
  }

  if (intent === "createIssue") {
    const description = form.get("description");
    const scope = form.get("scope");
    const linkedRef = form.get("linkedRef");
    if (typeof description !== "string" || typeof scope !== "string") {
      return json({ ok: false, error: "missing fields" }, { status: 400 });
    }
    // 计算下一个 refId
    const existing = await db.openIssue.findMany({
      where: { projectId: project.id }, select: { refId: true },
    });
    let max = 0;
    for (const r of existing) {
      const m = r.refId.match(/^OI-(\d+)$/);
      if (m) max = Math.max(max, parseInt(m[1], 10));
    }
    const refId = `OI-${String(max + 1).padStart(4, "0")}`;
    await db.openIssue.create({
      data: {
        projectId: project.id,
        refId,
        scope,
        linkedRef: typeof linkedRef === "string" && linkedRef ? linkedRef : null,
        description,
        status: "Open",
      },
    });
    return json({ ok: true });
  }

  return json({ ok: false, error: "未知操作" }, { status: 400 });
};

import { Form, useFetcher } from "@remix-run/react";
import { useState } from "react";

const SCOPE_COLOR: Record<string, string> = {
  CRS: "bg-paper border-warm-300 text-warm-700",
  SRS: "bg-paper border-warm-500 text-warm-700",
  SWRS: "bg-paper border-clay text-clay-dark",
  Cross: "bg-clay-light border-clay text-clay-dark",
};

export default function IssuesTab() {
  const { issues, canEdit } = useLoaderData<typeof loader>();
  const ctx = useOutletContext<OutletCtx>();
  const fetcher = useFetcher();
  const [showNew, setShowNew] = useState(false);

  return (
    <Card title="开放问题 (Open Issues)" badge="ASPICE Required">
      {canEdit && (
        <div className="mb-4 flex justify-end">
          <button
            type="button"
            onClick={() => setShowNew((v) => !v)}
            className="text-xs font-mono uppercase tracking-wider px-3 py-1.5 rounded border border-clay bg-clay-light text-clay-dark hover:bg-clay/20"
          >
            {showNew ? "取消" : "+ 新建 OI"}
          </button>
        </div>
      )}

      {showNew && canEdit && (
        <fetcher.Form method="post" className="mb-4 border border-warm-300 rounded-lg p-3 space-y-2 bg-warm-50/30">
          <input type="hidden" name="_action" value="createIssue" />
          <div className="flex gap-2">
            <select name="scope" required className="border border-warm-300 rounded px-2 py-1 text-sm bg-paper">
              <option value="CRS">CRS</option>
              <option value="SRS">SRS</option>
              <option value="SWRS">SWRS</option>
              <option value="Cross">Cross</option>
            </select>
            <input
              type="text"
              name="linkedRef"
              placeholder="关联 refId（可选）"
              className="flex-1 border border-warm-300 rounded px-2 py-1 text-sm font-mono bg-paper"
            />
          </div>
          <textarea
            name="description"
            required
            rows={3}
            placeholder="问题描述..."
            className="w-full border border-warm-300 rounded px-2 py-1 text-sm bg-paper"
          />
          <div className="flex justify-end gap-2">
            <button
              type="submit"
              disabled={fetcher.state !== "idle"}
              className="text-xs font-mono uppercase tracking-wider px-3 py-1.5 rounded border border-slate bg-slate text-paper hover:bg-clay disabled:opacity-50"
            >
              {fetcher.state !== "idle" ? "提交中..." : "提交"}
            </button>
          </div>
        </fetcher.Form>
      )}

      {issues.length === 0 ? (
        <div className="border border-dashed border-warm-300 rounded-lg bg-warm-50/30 px-6 py-12 text-center">
          <div className="font-mono text-xs uppercase tracking-widest text-warm-500 mb-2">Clean</div>
          <div className="font-serif text-base text-warm-700">暂无开放问题</div>
        </div>
      ) : (
        <div className="space-y-2">
          {issues.map((iss) => {
            const cls = SCOPE_COLOR[iss.scope] ?? SCOPE_COLOR.Cross;
            const statusColor = iss.status === "Open"
              ? "border-clay bg-clay-light text-clay-dark"
              : "border-olive/30 bg-olive/5 text-olive line-through";
            return (
              <div
                key={iss.id}
                className={clsx("border rounded-lg p-3 flex items-start gap-3", cls)}
              >
                <div className="flex flex-col items-center min-w-[80px]">
                  <span className="font-mono text-xs font-medium">{iss.refId}</span>
                  <span className="font-mono text-[10px] uppercase tracking-wider opacity-70">{iss.scope}</span>
                  {iss.linkedRef && (
                    <span className="font-mono text-[10px] opacity-70 mt-1">→ {iss.linkedRef}</span>
                  )}
                </div>
                <div className="flex-1 text-sm">
                  {iss.description}
                </div>
                <div className="flex items-center gap-2">
                  <span className={clsx("text-[10px] font-mono uppercase tracking-wider px-2 py-0.5 rounded-full border", statusColor)}>
                    {iss.status}
                  </span>
                  {canEdit && (
                    <fetcher.Form method="post">
                      <input type="hidden" name="_action" value={iss.status === "Open" ? "resolveIssue" : "reopenIssue"} />
                      <input type="hidden" name="id" value={iss.id} />
                      <button
                        type="submit"
                        className="text-[10px] font-mono uppercase tracking-wider px-2 py-0.5 rounded border border-warm-300 bg-paper text-warm-700 hover:border-slate hover:text-slate"
                      >
                        {iss.status === "Open" ? "✓ Resolve" : "↻ Reopen"}
                      </button>
                    </fetcher.Form>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
}
