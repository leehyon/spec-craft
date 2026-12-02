// app/routes/projects.$projectId._index.tsx
// 01 CRS 客户需求 tab
// - 上方：requirementDoc 输入（PDF 提取 + 手动输入）+ "提取 CRS" 按钮
// - 下方：RequirementTable 显示已抽取的 CRS 行（点行可展开编辑 / Accept / Reject）

import { useEffect, useState } from "react";
import type { LoaderFunction, ActionFunction } from "@remix-run/node";
import { json } from "@remix-run/node";
import { useLoaderData, useFetcher, useLocation, useOutletContext } from "@remix-run/react";
import toast from "react-hot-toast";
import { requireProjectAccess, requireUserId } from "~/utils/auth.server";
import { db } from "~/utils/db.server";
import { Button } from "~/components/Button";
import { Card } from "~/components/Card";
import { RequirementTable, type Row, type Column } from "~/components/RequirementTable";
import { extractRequirementFile } from "~/utils/file-extract.server";
import { claimSlot, releaseSlot } from "~/utils/idempotency.server";

type OutletCtx = {
  project: { id: string; name: string; forkedFromId: string | null };
  access: "owner" | "viewer";
};

type LoaderData = {
  crs: Row[];
  requirementDoc: string | null;
  canEdit: boolean;
};

export const loader: LoaderFunction = async ({ request, params }) => {
  const { projectId } = params;
  if (!projectId) throw new Response("项目不存在", { status: 404 });

  const { project, access } = await requireProjectAccess(request, projectId, "read");

  const crsRows = await db.crsItem.findMany({
    where: { projectId: project.id },
    orderBy: { refId: "asc" },
  });

  const crs: Row[] = crsRows.map((c) => ({
    id: c.id,
    refId: c.refId,
    statement: c.statement,
    category: c.category,
    status: c.status,
    priority: c.priority,
    sourceRef: c.sourceRef ?? "",
    rationale: c.rationale ?? "",
    issue: c.issue ?? "",
  }));

  return json<LoaderData>({
    crs,
    requirementDoc: project.requirementDoc,
    canEdit: access === "owner",
  });
};

export const action: ActionFunction = async ({ request, params }) => {
  const { projectId } = params;
  if (!projectId) return json({ ok: false, error: "项目不存在" }, { status: 404 });
  const userId = await requireUserId(request);
  const { project } = await requireProjectAccess(request, projectId, "write");

  const form = await request.formData();
  const intent = form.get("_action");

  // 1) 上传 PDF / 文本并保存到 requirementDoc
  if (intent === "uploadSource") {
    const file = form.get("file");
    if (!(file instanceof File)) {
      return json({ ok: false, error: "未选择文件" }, { status: 400 });
    }
    try {
      const extracted = await extractRequirementFile(file);
      await db.project.update({
        where: { id: project.id },
        data: { requirementDoc: extracted.text },
      });
      return json({ ok: true, charCount: extracted.charCount });
    } catch (e) {
      return json(
        { ok: false, error: e instanceof Error ? e.message : "提取失败" },
        { status: 400 },
      );
    }
  }

  // 2) 更新 requirementDoc（手写）
  if (intent === "updateRequirementDoc") {
    const doc = form.get("requirementDoc");
    if (typeof doc !== "string") {
      return json({ ok: false, error: "缺少 requirementDoc" }, { status: 400 });
    }
    await db.project.update({
      where: { id: project.id },
      data: { requirementDoc: doc },
    });
    return json({ ok: true });
  }

  // 3) 提取 CRS（调 LLM）
  if (intent === "extractCrs") {
    // 优先用 form 传过来的 sourceText（用户当前 textarea 内容，可能还没保存到 DB），
    // fallback 到 DB 的 requirementDoc（已保存的内容）
    const submittedText = form.get("sourceText");
    const sourceText = typeof submittedText === "string" && submittedText.trim().length > 0
      ? submittedText
      : (project.requirementDoc ?? "");
    if (!sourceText.trim()) {
      return json(
        { ok: false, error: "请先在编辑框填入需求文档，或上传 PDF / TXT" },
        { status: 200 },
      );
    }
    const slotKey = `user:${userId}:aspice-extract-crs`;
    if (!claimSlot(slotKey, 30_000)) {
      return json(
        { ok: false, error: "操作过于频繁，请稍候 30 秒后再试。" },
        { status: 200 },
      );
    }
    // try/finally 保证 slot 必定释放（无论成功/失败/网络异常）
    try {
      // 调用专门的 extract-crs endpoint，复用同一逻辑
      const baseUrl = new URL(request.url).origin;
      let resp: Response;
      try {
        resp = await fetch(`${baseUrl}/api/aspice/extract-crs`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Cookie: request.headers.get("Cookie") ?? "",
          },
          body: JSON.stringify({
            projectId: project.id,
            sourceText,
          }),
        });
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        console.error("[projects._index extractCrs] fetch failed:", msg);
        return json(
          { ok: false, error: `调用提取服务失败：${msg}` },
          { status: 200 },
        );
      }
      let data: { ok: boolean; items?: unknown[]; error?: string };
      try {
        data = (await resp.json()) as { ok: boolean; items?: unknown[]; error?: string };
      } catch {
        return json(
          { ok: false, error: `提取服务返回非 JSON（HTTP ${resp.status}）` },
          { status: 200 },
        );
      }
      if (!resp.ok || !data.ok) {
        return json(
          { ok: false, error: data.error || `提取失败（HTTP ${resp.status}）` },
          { status: 200 },
        );
      }
      return json({ ok: true, inserted: data.items?.length ?? 0 });
    } finally {
      releaseSlot(slotKey);
    }
  }

  // 4) 编辑某条 CRS（inline edit）
  if (intent === "updateCrs") {
    const id = form.get("id");
    const field = form.get("field");
    const value = form.get("value");
    if (typeof id !== "string" || typeof field !== "string" || typeof value !== "string") {
      return json({ ok: false, error: "参数缺失" }, { status: 400 });
    }
    await db.crsItem.update({ where: { id }, data: { [field]: value } });
    return json({ ok: true });
  }

  return json({ ok: false, error: "未知操作" }, { status: 400 });
};

export default function CrsTab() {
  const { crs, requirementDoc, canEdit } = useLoaderData<LoaderData>();
  const ctx = useOutletContext<OutletCtx>();
  const location = useLocation();

  const fileFetcher = useFetcher<{ ok: boolean; charCount?: number; error?: string }>();
  const extractFetcher = useFetcher<{ ok: boolean; inserted?: number; error?: string }>();
  const updateFetcher = useFetcher<{ ok: boolean; error?: string }>();
  // 润色走独立的 JSON API（/api/polish-requirement），不依赖本路由的 action
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const polishFetcher = useFetcher();

  // textarea 本地状态
  const [doc, setDoc] = useState(requirementDoc ?? "");
  // 当 loader 返回新的 requirementDoc（PDF 上传 / 润色保存后），同步本地状态
  useEffect(() => {
    setDoc(requirementDoc ?? "");
  }, [requirementDoc]);

  const [showUpload, setShowUpload] = useState(false);
  const [polishing, setPolishing] = useState(false);

  const columns: Column[] = [
    { key: "category", label: "Category", width: "w-28" },
    { key: "priority", label: "Priority", width: "w-20", hideOnMobile: true },
    { key: "sourceRef", label: "Source", width: "w-32", hideOnMobile: true },
  ];

  // 润色：POST 到 /api/polish-requirement 的 JSON endpoint
  const handlePolish = async () => {
    if (!doc.trim()) {
      toast.error("文本为空，无需润色");
      return;
    }
    if (doc.length > 32000) {
      toast.error("请先在编辑框里手动删减到 32,000 字符以内再润色");
      return;
    }
    setPolishing(true);
    try {
      const resp = await fetch("/api/polish-requirement", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: ctx.project.id,
          text: doc,
        }),
      });
      const data = (await resp.json()) as { ok: boolean; polished?: string; error?: string };
      if (!resp.ok || !data.ok || !data.polished) {
        throw new Error(data.error || `服务返回 ${resp.status}`);
      }
      setDoc(data.polished);
      toast.success("✓ 已润色，可继续编辑或保存");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "润色失败");
    } finally {
      setPolishing(false);
    }
  };

  return (
    <div className="space-y-6">
      <Card
        title="01 客户需求文档（CRS 源材料）"
        badge="Customer Source"
      >
        <div className="space-y-4">
          {/* 上传模式切换 + 文件上传 */}
          {canEdit && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setShowUpload((v) => !v)}
                className="text-xs font-mono uppercase tracking-wider px-3 py-1.5 rounded border border-warm-300 bg-paper text-warm-700 hover:border-slate hover:text-slate"
              >
                {showUpload ? "✕ 关闭上传" : "📄 上传 PDF / TXT"}
              </button>
              {showUpload && (
                <fileFetcher.Form method="post" encType="multipart/form-data" action="?index" className="flex items-center gap-2">
                  <input type="hidden" name="_action" value="uploadSource" />
                  <input
                    type="file"
                    name="file"
                    accept=".pdf,.txt,.md,application/pdf,text/plain,text/markdown"
                    className="text-xs font-sans file:mr-3 file:py-1 file:px-3 file:rounded file:border file:border-warm-300 file:bg-paper file:text-warm-700 hover:file:border-slate"
                  />
                  <button
                    type="submit"
                    disabled={fileFetcher.state !== "idle"}
                    className="text-xs font-mono uppercase tracking-wider px-3 py-1.5 rounded border border-slate bg-slate text-paper hover:bg-clay disabled:opacity-50"
                  >
                    {fileFetcher.state !== "idle" ? "上传中..." : "上传"}
                  </button>
                  {fileFetcher.data?.error && (
                    <span className="text-xs text-clay-dark font-mono">✕ {fileFetcher.data.error}</span>
                  )}
                </fileFetcher.Form>
              )}
            </div>
          )}

          <textarea
            value={doc}
            onChange={(e) => setDoc(e.target.value)}
            disabled={!canEdit}
            placeholder="粘贴客户的需求文档（合同条款 / 邮件 / 规格书等）…或点击上方「上传 PDF / TXT」自动提取"
            rows={5} maxLength={32000}
            className="w-full border border-warm-300 rounded p-3 font-mono text-xs bg-paper text-slate focus:outline-none focus:ring-1 focus:ring-slate disabled:bg-warm-50/50 disabled:text-warm-500"
          />

          {/* textarea 操作行：字符计数 + 主操作三件套（润色 / 保存 / 提取 CRS） */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-warm-200 pt-3">
            <span className="text-[11px] font-mono uppercase tracking-wider text-warm-500">
              当前 {doc.length.toLocaleString()} / 32,000 字符
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {canEdit && (
                <button
                  type="button"
                  onClick={handlePolish}
                  disabled={!doc.trim() || polishing || doc.length > 32000}
                  title={doc.length > 32000 ? "请先删减到 32,000 字符以内" : "让 AI 整理语言、去除口语化"}
                  className="text-xs font-mono uppercase tracking-wider px-3 py-1.5 rounded border border-warm-300 bg-paper text-warm-700 hover:border-warm-500 disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  {polishing ? "✦ 润色中..." : "✦ AI 润色"}
                </button>
              )}
              {canEdit && (
                <updateFetcher.Form method="post" action="?index">
                  <input type="hidden" name="_action" value="updateRequirementDoc" />
                  <input type="hidden" name="requirementDoc" value={doc} />
                  <button
                    type="submit"
                    disabled={updateFetcher.state !== "idle"}
                    className="text-xs font-mono uppercase tracking-wider px-3 py-1.5 rounded border border-warm-300 bg-paper text-warm-700 hover:border-warm-500 disabled:opacity-50"
                  >
                    {updateFetcher.state !== "idle" ? "保存中..." : "保存"}
                  </button>
                </updateFetcher.Form>
              )}
              {/* 主操作：提取 CRS — 上传到 02 表格 */}
              {canEdit && (
                <extractFetcher.Form method="post" action="?index">
                  <input type="hidden" name="_action" value="extractCrs" />
                  {/* 传当前 textarea 的内容（即使未保存到 DB 也能用） */}
                  <input type="hidden" name="sourceText" value={doc} />
                  <button
                    type="submit"
                    disabled={!doc.trim() || extractFetcher.state !== "idle"}
                    title={!doc.trim() ? "请先在编辑框填入或上传需求文档" : "让 AI 把客户原始需求拆解为结构化 CRS 条目"}
                    className="text-xs font-mono uppercase tracking-wider px-4 py-2 rounded border-2 border-slate bg-slate text-paper hover:bg-clay hover:border-clay disabled:opacity-40 disabled:cursor-not-allowed disabled:border-warm-300 disabled:bg-paper disabled:text-warm-400 shadow-sm font-semibold"
                  >
                    {extractFetcher.state !== "idle"
                      ? "提取中…"
                      : "✦ 提取 CRS →"}
                  </button>
                </extractFetcher.Form>
              )}
            </div>
          </div>

          {/* 上传成功的下一步提示 */}
          {fileFetcher.data?.ok && fileFetcher.data.charCount !== undefined && (
            <div className="border border-olive/30 bg-olive/5 rounded-lg px-4 py-2.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="text-base">📥</span>
                <span className="text-sm font-sans text-olive-dark">
                  已从文件提取 <span className="font-mono font-semibold">{fileFetcher.data.charCount.toLocaleString()}</span> 字符到上方编辑框。
                </span>
              </div>
              <span className="text-xs font-mono uppercase tracking-wider text-olive-dark">
                下一步：点击右上「提取 CRS →」
              </span>
            </div>
          )}

          {extractFetcher.data?.ok && extractFetcher.data.inserted !== undefined && (
            <div className="border border-olive/30 bg-olive/5 rounded-lg px-4 py-2.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="text-base">✨</span>
                <span className="text-sm font-sans text-olive-dark">
                  已新增 <span className="font-mono font-semibold">{extractFetcher.data.inserted}</span> 条 CRS 客户需求到下方 02 表格。
                </span>
              </div>
              <a
                href="#crs-table"
                className="text-xs font-mono uppercase tracking-wider px-3 py-1.5 rounded border border-olive/40 bg-paper text-olive hover:bg-olive/10"
              >
                ↓ 跳到表格
              </a>
            </div>
          )}
          {extractFetcher.data?.error && (
            <div className="border border-clay bg-clay-light rounded-lg px-4 py-2.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="text-base">⚠️</span>
                <span className="text-sm font-sans text-clay-dark">
                  {extractFetcher.data.error}
                </span>
              </div>
              <span className="text-xs font-mono uppercase tracking-wider text-clay-dark">
                已恢复后可重试
              </span>
            </div>
          )}

          {ctx.access === "viewer" && (

            <div className="text-xs text-warm-500 font-mono italic">
              ⓘ 你以 Viewer 身份浏览，无法编辑
              {ctx.project.forkedFromId && (
                <>
                  {" · "}
                  <a
                    href={`/projects/${ctx.project.forkedFromId}`}
                    className="text-clay-dark underline hover:text-slate"
                  >
                    查看上游 →
                  </a>
                </>
              )}
            </div>
          )}
        </div>
      </Card>

      <Card title="02 已提取 CRS" badge="Customer Requirements">
        <RequirementTable
          rows={crs}
          columns={columns}
          canEdit={canEdit}
          updateAction="updateCrs"
          updateActionUrl={location.pathname}
        />
      </Card>
    </div>
  );
}
