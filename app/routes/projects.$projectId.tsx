import { json } from "@remix-run/node";
import type { ActionFunction, LoaderFunction } from "@remix-run/node";
import {
  Outlet,
  useFetcher,
  useLoaderData,
  NavLink,
  Link,
  useNavigate,
} from "@remix-run/react";
import { useEffect, useRef, useState } from "react";
import { requireProjectAccess } from "~/utils/auth.server";
import { db } from "~/utils/db.server";
import clsx from "clsx";

type Counts = {
  crs: number;
  srs: number;
  swrs: number;
  tc: number;
  openIssues: number;
};
type LoaderData = {
  project: {
    id: string;
    name: string;
    description: string | null;
    visibility: string;
    forkedFromId: string | null;
    createdAt: string;
    updatedAt: string;
    counts: Counts;
  };
  access: "owner" | "viewer";
};

export const loader: LoaderFunction = async ({ request, params }) => {
  const { projectId } = params;
  if (!projectId) {
    throw new Response("项目不存在", { status: 404 });
  }
  const { project, access } = await requireProjectAccess(request, projectId, "read");

  // 一次性并行查 5 个 count
  const [crs, srs, swrs, tc, openIssues] = await Promise.all([
    db.crsItem.count({ where: { projectId: project.id } }),
    db.srsItem.count({ where: { projectId: project.id } }),
    db.swrsItem.count({ where: { projectId: project.id } }),
    db.testCase.count({ where: { projectId: project.id } }),
    db.openIssue.count({ where: { projectId: project.id, status: "Open" } }),
  ]);

  return json<LoaderData>({
    project: {
      id: project.id,
      name: project.name,
      description: project.description,
      visibility: project.visibility,
      forkedFromId: project.forkedFromId,
      createdAt: project.createdAt.toISOString(),
      updatedAt: project.updatedAt.toISOString(),
      counts: { crs, srs, swrs, tc, openIssues },
    },
    access,
  });
};

// 仅 owner 可触发。带 projectId 输入防误删。
export const action: ActionFunction = async ({ request, params }) => {
  const { projectId } = params;
  if (!projectId) {
    return json({ ok: false, error: "项目不存在" }, { status: 404 });
  }
  // 1. 强制 write intent —— viewer 进不来
  const { project, userId } = await requireProjectAccess(request, projectId, "write");

  const form = await request.formData();
  const intent = form.get("_action");

  if (intent === "deleteProject") {
    // 2. 二次确认：必须输入完整 project name 才能删除
    const confirmName = String(form.get("confirmName") ?? "").trim();
    if (confirmName !== project.name) {
      return json(
        { ok: false, error: `项目名不匹配（期望 "${project.name}"）` },
        { status: 400 },
      );
    }
    // 3. Prisma cascade 自动删除 CrsItem / SrsItem / SwrsItem / TestCase / OpenIssue / AiRun / ProjectViewer
    //    这是一个大批量 DELETE（11 CRS + 多 SWRS/TC + AiRun 等），
    //    默认 5s timeout 不够。Prisma 提供 client engine config 或一次性 transaction。
    try {
      await db.$transaction(
        [
          db.openIssue.deleteMany({ where: { projectId: project.id } }),
          db.aiRun.deleteMany({ where: { projectId: project.id } }),
          db.testCase.deleteMany({ where: { projectId: project.id } }),
          db.swrsItem.deleteMany({ where: { projectId: project.id } }),
          db.srsItem.deleteMany({ where: { projectId: project.id } }),
          db.crsItem.deleteMany({ where: { projectId: project.id } }),
          db.projectViewer.deleteMany({ where: { projectId: project.id } }),
          db.project.delete({ where: { id: project.id } }),
        ],
        { timeout: 60_000, maxWait: 10_000 },
      );
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      console.error("[projects.$projectId] delete failed:", msg);
      return json(
        { ok: false, error: `删除失败：${msg}` },
        { status: 500 },
      );
    }
    console.log(`[projects.$projectId] project deleted: id=${project.id} by user=${userId}`);
    // 不返回 redirect：fetcher.submit 收到 redirect response 时 data 变 undefined，
    // 客户端 useEffect 拿不到 ok:true。改为返回 json 让客户端主动 navigate。
    return json({ ok: true, deletedId: project.id, deletedName: project.name });
  }

  return json({ ok: false, error: "未知操作" }, { status: 400 });
};

const TABS = [
  { name: "01 CRS 客户需求", path: "" },
  { name: "02 SRS 系统需求", path: "srs" },
  { name: "03 SWRS 软件需求", path: "swrs" },
  { name: "04 TC 测试用例", path: "tests" },
  { name: "05 追溯矩阵", path: "traceability" },
  { name: "06 开放问题", path: "issues" },
];

export default function ProjectLayout() {
  const { project, access } = useLoaderData<LoaderData>();
  const { counts } = project;

  return (
    <div className="space-y-8 py-2">
      {/* 顶部 banner：项目元信息 + 状态条 + 权限徽章 */}
      <div className="border-b border-warm-300 pb-6 space-y-4">
        <div className="flex items-center gap-2 font-mono text-xs text-warm-500">
          <Link to="/dashboard" className="hover:text-slate transition-colors">
            工作台
          </Link>
          <span>/</span>
          <span className="text-slate font-medium">{project.name}</span>
          <span className={`ml-2 px-2 py-0.5 rounded-full border text-[10px] uppercase tracking-wider ${
            project.visibility === "public"
              ? "border-olive/30 bg-olive/5 text-olive"
              : "border-warm-300 bg-warm-50 text-warm-700"
          }`}>
            {project.visibility === "public" ? "🌐 Public" : "🔒 Private"}
          </span>
          {project.forkedFromId && (
            <span className="px-2 py-0.5 rounded-full border border-warm-300 bg-warm-50 text-warm-700 text-[10px] uppercase tracking-wider">
              🍴 Fork
            </span>
          )}
          <span className={`ml-2 px-2 py-0.5 rounded-full border text-[10px] uppercase tracking-wider ${
            access === "owner"
              ? "border-clay bg-clay-light text-clay-dark"
              : "border-warm-300 bg-warm-50 text-warm-700"
          }`}>
            {access === "owner" ? "Owner" : "Viewer"}
          </span>
          {access === "owner" && <DeleteProjectButton projectName={project.name} />}
        </div>

        <div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-4">
          <div className="space-y-1.5">
            <h1 className="font-serif text-3xl sm:text-4xl font-normal text-slate">{project.name}</h1>
            {project.description && (
              <p className="text-sm text-warm-700 font-sans">{project.description}</p>
            )}
          </div>
          <div className="font-mono text-xs text-warm-500">
            更新于 {new Date(project.updatedAt).toLocaleDateString("zh-CN")}
          </div>
        </div>

        {/* ASPICE 需求矩阵统计条 */}
        <div className="flex flex-wrap gap-2 pt-2">
          <Stat label="CRS" n={counts.crs} />
          <Stat label="SRS" n={counts.srs} />
          <Stat label="SWRS" n={counts.swrs} />
          <Stat label="TC" n={counts.tc} />
          <Stat label="OI" n={counts.openIssues} alarm={counts.openIssues > 0} />
        </div>
      </div>

      {/* 6 tab pills */}
      <div className="space-y-8">
        <div className="flex flex-wrap gap-2 border-b border-warm-200 pb-4">
          {TABS.map((tab) => {
            const tabPath = tab.path
              ? `/projects/${project.id}/${tab.path}`
              : `/projects/${project.id}`;
            return (
              <NavLink
                key={tab.name}
                to={tabPath}
                className={({ isActive }) => clsx(
                  "px-4 py-1.5 text-xs font-mono uppercase tracking-wider rounded-full border transition-all duration-150",
                  isActive
                    ? "border-slate bg-slate text-paper font-semibold shadow-sm"
                    : "border-warm-300 bg-paper text-warm-700 hover:border-slate hover:text-slate"
                )}
                end={tab.path === ""}
              >
                {tab.name}
              </NavLink>
            );
          })}
        </div>

        <div>
          <Outlet context={{ project, access }} />
        </div>
      </div>
    </div>
  );
}

function Stat({ label, n, alarm }: { label: string; n: number; alarm?: boolean }) {
  return (
    <span
      className={clsx(
        "inline-flex items-center gap-1.5 px-3 py-1 rounded-full border font-mono text-[11px] uppercase tracking-wider",
        alarm
          ? "border-clay bg-clay-light text-clay-dark"
          : "border-warm-300 bg-warm-50 text-warm-700"
      )}
    >
      <span className="font-semibold">{n}</span>
      <span>{label}</span>
    </span>
  );
}


// ============================================================================
// DeleteProjectButton: owner-only, 双层确认（modal + 输入完整项目名）
// ============================================================================
function DeleteProjectButton({ projectName }: { projectName: string }) {
  const [open, setOpen] = useState(false);
  const [confirmInput, setConfirmInput] = useState("");
  const navigate = useNavigate();
  const fetcher = useFetcher<{ ok: boolean; error?: string }>();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!dialogRef.current) return;
    if (open && !dialogRef.current.open) dialogRef.current.showModal();
    if (!open && dialogRef.current.open) dialogRef.current.close();
  }, [open]);

  useEffect(() => {
    if (open) {
      // 打开时聚焦 input + 清空
      setConfirmInput("");
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [open]);

  // 监听 ESC 关闭
  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    const onCancel = (e: Event) => {
      e.preventDefault();
      setOpen(false);
    };
    dlg.addEventListener("cancel", onCancel);
    return () => dlg.removeEventListener("cancel", onCancel);
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const fd = new FormData();
    fd.append("_action", "deleteProject");
    fd.append("confirmName", confirmInput.trim());
    fetcher.submit(fd, { method: "post" });
  };

  // 服务端删除成功后 navigate 到 dashboard
  useEffect(() => {
    const data = fetcher.data as { ok?: boolean; deletedId?: string; deletedName?: string } | undefined;
    if (data?.ok && data.deletedId) {
      setOpen(false);
      navigate("/dashboard?deleted=" + encodeURIComponent(data.deletedName || projectName));
    }
  }, [fetcher.data, navigate, projectName]);

  const isMatch = confirmInput.trim() === projectName;
  const submitting = fetcher.state !== "idle";
  const errMsg = fetcher.data && !(fetcher.data as { ok: boolean }).ok
    ? (fetcher.data as { error?: string }).error
    : null;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        title="删除整个项目（不可恢复）"
        className="ml-2 px-2.5 py-0.5 rounded-full border border-clay/40 bg-paper text-clay-dark text-[10px] font-mono uppercase tracking-wider hover:bg-clay-light hover:border-clay transition-colors"
      >
        🗑 删除
      </button>

      <dialog
        ref={dialogRef}
        onClick={(e) => {
          // 点击 backdrop 关闭
          if (e.target === dialogRef.current) setOpen(false);
        }}
        className="backdrop:bg-slate/40 rounded-xl p-0 max-w-md w-full bg-paper border border-warm-300 shadow-2xl"
      >
        <div className="p-6">
          <div className="flex items-start gap-3 mb-4">
            <div className="w-10 h-10 rounded-full bg-clay-light border border-clay/40 flex items-center justify-center text-xl">
              🗑
            </div>
            <div className="flex-1">
              <h3 className="font-serif text-lg font-medium text-slate">
                删除项目「{projectName}」？
              </h3>
              <p className="text-xs text-warm-500 mt-1">
                此操作不可撤销。所有 CRS / SRS / SWRS / TestCase / OpenIssue / AI 审计都会被清除。
              </p>
            </div>
          </div>

          {errMsg && (
            <div className="mb-3 border border-clay bg-clay-light rounded px-3 py-2 text-xs text-clay-dark">
              ✕ {errMsg}
            </div>
          )}

          <form onSubmit={handleSubmit}>
            <label className="block text-xs font-mono uppercase tracking-wider text-warm-500 mb-1.5">
              输入项目名以确认删除
            </label>
            <input
              ref={inputRef}
              type="text"
              value={confirmInput}
              onChange={(e) => setConfirmInput(e.target.value)}
              placeholder={projectName}
              className="w-full border border-warm-300 rounded px-3 py-2 font-mono text-sm bg-paper focus:outline-none focus:ring-1 focus:ring-clay"
              disabled={submitting}
              autoComplete="off"
            />
            <p className="mt-1.5 text-[11px] font-mono text-warm-500">
              粘贴或输入 <span className="text-slate font-medium">{projectName}</span>
            </p>

            <div className="flex justify-end gap-2 mt-5 pt-4 border-t border-warm-200">
              <button
                type="button"
                onClick={() => setOpen(false)}
                disabled={submitting}
                className="px-3 py-1.5 text-xs font-mono uppercase tracking-wider rounded border border-warm-300 bg-paper text-warm-700 hover:border-warm-500 disabled:opacity-50"
              >
                取消
              </button>
              <button
                type="submit"
                disabled={!isMatch || submitting}
                className="px-3 py-1.5 text-xs font-mono uppercase tracking-wider rounded border border-clay bg-clay text-paper hover:bg-clay-dark disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {submitting ? "删除中…" : "永久删除"}
              </button>
            </div>
          </form>
        </div>
      </dialog>
    </>
  );
}
