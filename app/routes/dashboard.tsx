import { json } from "@remix-run/node";
import { useLoaderData, Link, useSearchParams } from "@remix-run/react";
import { requireUserId } from "~/utils/auth.server";
import { db } from "~/utils/db.server";
import type { LoaderFunction } from "@remix-run/node";

type Counts = {
  crs: number;
  srs: number;
  swrs: number;
  tc: number;
  openIssues: number;
  aiRuns: number;
};

type ProjectSummary = {
  id: string;
  name: string;
  description: string | null;
  visibility: "private" | "public";
  forkedFromId: string | null;
  createdAt: string;
  updatedAt: string;
  counts: Counts;
  /** Traceability gaps (SRS/SWRS/TC without parent) */
  gaps: {
    srsOrphan: number;
    swrsOrphan: number;
    tcOrphan: number;
  };
  /** Most recent activity timestamp (any insert or update) */
  lastActivityAt: string;
  accessRole: "owner" | "viewer";
  ownerEmail: string;
};

type LoaderData = {
  projects: ProjectSummary[];
  totals: {
    projects: number;
    crs: number;
    srs: number;
    swrs: number;
    tc: number;
    openIssues: number;
    totalGaps: number;
  };
};

export const loader: LoaderFunction = async ({ request }) => {
  const userId = await requireUserId(request);

  // 1. 我拥有的项目 + 我作为 viewer 的项目（去重）
  const [owned, viewerLinks] = await Promise.all([
    db.project.findMany({
      where: { userId },
      select: {
        id: true, name: true, description: true, visibility: true,
        forkedFromId: true, createdAt: true, updatedAt: true,
        user: { select: { email: true } },
      },
    }),
    db.projectViewer.findMany({
      where: { userId },
      select: {
        project: {
          select: {
            id: true, name: true, description: true, visibility: true,
            forkedFromId: true, createdAt: true, updatedAt: true,
            user: { select: { email: true } },
          },
        },
      },
    }),
  ]);

  // 2. 合并 + 去重（若 user 同时是 owner 和 viewer，不会发生，但稳妥起见）
  const projectMap = new Map<string, {
    id: string;
    name: string;
    description: string | null;
    visibility: "private" | "public";
    forkedFromId: string | null;
    createdAt: Date;
    updatedAt: Date;
    ownerEmail: string;
    accessRole: "owner" | "viewer";
  }>();

  for (const p of owned) {
    projectMap.set(p.id, {
      id: p.id, name: p.name, description: p.description, visibility: p.visibility as "private" | "public",
      forkedFromId: p.forkedFromId, createdAt: p.createdAt, updatedAt: p.updatedAt,
      ownerEmail: p.user.email, accessRole: "owner",
    });
  }
  for (const v of viewerLinks) {
    const p = v.project;
    if (!projectMap.has(p.id)) {
      projectMap.set(p.id, {
        id: p.id, name: p.name, description: p.description, visibility: p.visibility as "private" | "public",
        forkedFromId: p.forkedFromId, createdAt: p.createdAt, updatedAt: p.updatedAt,
        ownerEmail: p.user.email, accessRole: "viewer",
      });
    }
  }

  // 3. 对每个项目并行查 7 张表 + 找最近活动时间戳
  const projectIds = Array.from(projectMap.keys());
  const summaries: ProjectSummary[] = await Promise.all(
    projectIds.map(async (id): Promise<ProjectSummary> => {
      const meta = projectMap.get(id)!;
      const [
        crs, srs, swrs, tc, openIssues, aiRuns,
        latestAiRun, latestCrs, latestSrs, latestSwrs, latestTc, latestIssue,
        srsOrphan, swrsOrphan, tcOrphan,
      ] = await Promise.all([
        db.crsItem.count({ where: { projectId: id } }),
        db.srsItem.count({ where: { projectId: id } }),
        db.swrsItem.count({ where: { projectId: id } }),
        db.testCase.count({ where: { projectId: id } }),
        db.openIssue.count({ where: { projectId: id, status: "Open" } }),
        db.aiRun.count({ where: { projectId: id } }),
        db.aiRun.findFirst({ where: { projectId: id }, orderBy: { finishedAt: "desc" }, select: { finishedAt: true } }),
        db.crsItem.findFirst({ where: { projectId: id }, orderBy: { createdAt: "desc" }, select: { createdAt: true } }),
        db.srsItem.findFirst({ where: { projectId: id }, orderBy: { createdAt: "desc" }, select: { createdAt: true } }),
        db.swrsItem.findFirst({ where: { projectId: id }, orderBy: { createdAt: "desc" }, select: { createdAt: true } }),
        db.testCase.findFirst({ where: { projectId: id }, orderBy: { createdAt: "desc" }, select: { createdAt: true } }),
        db.openIssue.findFirst({ where: { projectId: id }, orderBy: { createdAt: "desc" }, select: { createdAt: true } }),
        db.srsItem.count({ where: { projectId: id, parentCrsId: null } }),
        db.swrsItem.count({ where: { projectId: id, parentSrsId: null } }),
        db.testCase.count({ where: { projectId: id, parentSwrsId: null } }),
      ]);

      // 最近活动时间：取所有时间戳最大值
      const candidates = [
        meta.updatedAt,
        latestAiRun?.finishedAt,
        latestCrs?.createdAt,
        latestSrs?.createdAt,
        latestSwrs?.createdAt,
        latestTc?.createdAt,
        latestIssue?.createdAt,
      ].filter((d): d is Date => !!d);
      const lastActivityAt = candidates.length > 0
        ? new Date(Math.max(...candidates.map((d) => d.getTime())))
        : meta.updatedAt;

      return {
        id: meta.id,
        name: meta.name,
        description: meta.description,
        visibility: meta.visibility,
        forkedFromId: meta.forkedFromId,
        createdAt: meta.createdAt.toISOString(),
        updatedAt: meta.updatedAt.toISOString(),
        counts: { crs, srs, swrs, tc, openIssues, aiRuns },
        gaps: { srsOrphan, swrsOrphan, tcOrphan },
        lastActivityAt: lastActivityAt.toISOString(),
        accessRole: meta.accessRole,
        ownerEmail: meta.ownerEmail,
      };
    })
  );

  // 4. 按 lastActivityAt 倒序
  summaries.sort((a, b) => b.lastActivityAt.localeCompare(a.lastActivityAt));

  // 5. 全局汇总
  const totals = {
    projects: summaries.length,
    crs: summaries.reduce((s, p) => s + p.counts.crs, 0),
    srs: summaries.reduce((s, p) => s + p.counts.srs, 0),
    swrs: summaries.reduce((s, p) => s + p.counts.swrs, 0),
    tc: summaries.reduce((s, p) => s + p.counts.tc, 0),
    openIssues: summaries.reduce((s, p) => s + p.counts.openIssues, 0),
    totalGaps: summaries.reduce(
      (s, p) => s + p.gaps.srsOrphan + p.gaps.swrsOrphan + p.gaps.tcOrphan,
      0,
    ),
  };

  return json<LoaderData>({ projects: summaries, totals });
};

// 格式化"x 分钟前" / "x 小时前" / "x 天前"
function relativeTime(iso: string): string {
  const now = Date.now();
  const then = new Date(iso).getTime();
  const diff = now - then;
  if (diff < 0) return "刚刚";
  const m = Math.floor(diff / 60_000);
  if (m < 1) return "刚刚";
  if (m < 60) return `${m} 分钟前`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} 小时前`;
  const d = Math.floor(h / 24);
  if (d < 7) return `${d} 天前`;
  return new Date(iso).toLocaleDateString("zh-CN");
}

export default function Dashboard() {
  const { projects, totals } = useLoaderData<LoaderData>();
  const [searchParams, setSearchParams] = useSearchParams();
  const deletedName = searchParams.get("deleted");

  return (
    <div>
      {deletedName && (
        <div className="mb-6 border border-olive/30 bg-olive/5 rounded-lg px-4 py-2.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm font-sans text-olive-dark">
            <span>🗑</span>
            <span>
              已删除项目「<span className="font-mono font-medium">{deletedName}</span>」及其所有数据
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              const sp = new URLSearchParams(searchParams);
              sp.delete("deleted");
              setSearchParams(sp, { replace: true });
            }}
            className="text-xs font-mono uppercase tracking-wider text-olive-dark hover:text-slate"
          >
            ✕
          </button>
        </div>
      )}

      <div className="space-y-12 py-2">
        {/* 头部导航与标题 */}
        <div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-6 border-b border-warm-300 pb-6">
          <div className="space-y-2">
            <div className="font-mono text-xs uppercase tracking-widest text-warm-500 flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-clay"></span>
              <span>Workspace</span>
            </div>
            <h1 className="font-serif text-4xl sm:text-5xl font-normal text-slate">
              项目控制台
            </h1>
            <p className="text-sm text-warm-700 font-sans">
              当前可访问 {projects.length} 个需求工程。所有项目跨链路的 ASPICE 数据一站汇总。
            </p>
          </div>

          <div>
            <Link
              to="/new-project"
              className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-mono uppercase tracking-wider rounded border border-slate bg-slate text-paper hover:bg-clay hover:border-clay transition-colors shadow-sm"
            >
              <span>+</span> 新建分析工程
            </Link>
          </div>
        </div>

        {/* 全局统计行 */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <StatTile label="项目" n={totals.projects} icon="◇" />
          <StatTile label="CRS" n={totals.crs} icon="▤" />
          <StatTile label="SRS" n={totals.srs} icon="▦" />
          <StatTile label="SWRS" n={totals.swrs} icon="▩" />
          <StatTile label="TC" n={totals.tc} icon="▣" />
          <StatTile
            label="追溯缺口"
            n={totals.totalGaps}
            icon="✕"
            alarm={totals.totalGaps > 0}
          />
        </div>

        {projects.length === 0 ? (
          <div className="rounded-xl border border-dashed border-warm-300 bg-paper py-16 px-6 text-center space-y-5">
            <div className="mx-auto w-14 h-14 rounded-full border border-warm-300 bg-warm-100 flex items-center justify-center text-warm-500 font-mono text-sm">
              00
            </div>
            <div className="space-y-2">
              <h3 className="font-serif text-xl font-medium text-slate">暂无需求工程</h3>
              <p className="text-sm text-warm-700 font-sans max-w-md mx-auto">
                创建您的首个工程，录入需求文档后逐层派生 CRS / SRS / SWRS / TestCase。
              </p>
            </div>
            <div className="pt-2">
              <Link
                to="/new-project"
                className="inline-flex items-center px-5 py-2.5 text-xs font-mono uppercase tracking-wider rounded border border-slate bg-slate text-paper hover:bg-clay hover:border-clay transition-colors"
              >
                立刻新建工程 →
              </Link>
            </div>
          </div>
        ) : (
          <div className="space-y-6">
            <div className="flex items-baseline justify-between border-b border-warm-200 pb-3">
              <h2 className="font-serif text-2xl font-normal text-slate">我的工程</h2>
              <span className="font-mono text-xs text-warm-500">
                {projects.filter((p) => p.accessRole === "owner").length} owned · {projects.filter((p) => p.accessRole === "viewer").length} shared
              </span>
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {projects.map((p, i) => (
                <ProjectCard key={p.id} project={p} index={i} />
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function StatTile({ label, n, icon, alarm }: { label: string; n: number; icon: string; alarm?: boolean }) {
  return (
    <div
      className={
        "rounded-lg border px-4 py-3 " +
        (alarm
          ? "border-clay/40 bg-clay-light"
          : "border-warm-300 bg-paper")
      }
    >
      <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-wider text-warm-500 mb-1">
        <span>{label}</span>
        <span className={"text-base " + (alarm ? "text-clay-dark" : "text-warm-700")}>{icon}</span>
      </div>
      <div
        className={
          "font-serif text-2xl font-normal " +
          (alarm ? "text-clay-dark" : "text-slate")
        }
      >
        {n}
      </div>
    </div>
  );
}

function ProjectCard({ project, index }: { project: ProjectSummary; index: number }) {
  const c = project.counts;
  const totalGaps =
    project.gaps.srsOrphan + project.gaps.swrsOrphan + project.gaps.tcOrphan;
  const isOwner = project.accessRole === "owner";
  const isFork = !!project.forkedFromId;
  const isPublic = project.visibility === "public";

  // 链路健康度：是否有完整链（CRS → SRS → SWRS → TC）且 0 缺口
  const chainComplete =
    c.crs > 0 && c.srs > 0 && c.swrs > 0 && c.tc > 0 && totalGaps === 0;

  return (
    <Link
      to={`/projects/${project.id}`}
      className="group rounded-xl border border-warm-300 bg-paper hover:border-warm-400 hover:shadow-warm transition-all duration-200 flex flex-col overflow-hidden p-6"
    >
      {/* 头部：编号 + 状态标签 */}
      <div className="flex items-center justify-between mb-3">
        <span className="font-mono text-xs text-clay font-medium">
          #{String(index + 1).padStart(2, "0")}
        </span>
        <div className="flex items-center gap-1.5">
          {isPublic && (
            <span className="font-mono text-[9px] uppercase tracking-wider px-2 py-0.5 rounded-full border border-olive/30 bg-olive/5 text-olive">
              🌐 Public
            </span>
          )}
          {isFork && (
            <span className="font-mono text-[9px] uppercase tracking-wider px-2 py-0.5 rounded-full border border-warm-300 bg-warm-50 text-warm-700">
              🍴 Fork
            </span>
          )}
          <span
            className={
              "font-mono text-[9px] uppercase tracking-wider px-2 py-0.5 rounded-full border " +
              (isOwner
                ? "border-clay bg-clay-light text-clay-dark"
                : "border-warm-300 bg-warm-50 text-warm-700")
            }
          >
            {isOwner ? "Owner" : "Viewer"}
          </span>
          {chainComplete && (
            <span className="font-mono text-[9px] uppercase tracking-wider px-2 py-0.5 rounded-full border border-olive/30 bg-olive/5 text-olive">
              ● Complete
            </span>
          )}
        </div>
      </div>

      {/* 标题 + 描述 */}
      <div className="space-y-2 mb-5">
        <h3 className="font-serif text-xl font-medium text-slate group-hover:text-clay-dark transition-colors line-clamp-1">
          {project.name}
        </h3>
        {project.description && (
          <p className="text-xs text-warm-700 font-sans line-clamp-2 leading-relaxed">
            {project.description}
          </p>
        )}
      </div>

      {/* 4 个数量统计 + 缺口提示 */}
      <div className="grid grid-cols-4 gap-2 mb-4">
        <CountPill label="CRS" n={c.crs} color="olive" />
        <CountPill label="SRS" n={c.srs} color={c.srs > 0 ? "olive" : "warm"} />
        <CountPill label="SWRS" n={c.swrs} color={c.swrs > 0 ? "olive" : "warm"} />
        <CountPill label="TC" n={c.tc} color={c.tc > 0 ? "olive" : "warm"} />
      </div>

      {/* 缺口 + OI + AI 调用次数 */}
      <div className="flex flex-wrap items-center gap-2 text-[10px] font-mono text-warm-500 mb-4">
        {totalGaps > 0 && (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-clay/40 bg-clay-light text-clay-dark">
            <span>✕</span>
            <span>{totalGaps} 缺口</span>
          </span>
        )}
        {c.openIssues > 0 && (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-warm-300 bg-warm-50 text-warm-700">
            <span>⚠</span>
            <span>{c.openIssues} OI</span>
          </span>
        )}
        {c.aiRuns > 0 && (
          <span className="text-warm-500">· AI 调用 {c.aiRuns} 次</span>
        )}
      </div>

      {/* 底部：owner + 最后活动 */}
      <div className="pt-4 mt-auto border-t border-warm-200 flex items-center justify-between text-[10px] font-mono text-warm-500">
        <span className="truncate" title={project.ownerEmail}>{project.ownerEmail}</span>
        <span>{relativeTime(project.lastActivityAt)}</span>
      </div>
    </Link>
  );
}

function CountPill({ label, n, color }: { label: string; n: number; color: "olive" | "warm" }) {
  return (
    <div
      className={
        "rounded-md border px-2 py-1.5 text-center " +
        (color === "olive"
          ? "border-olive/30 bg-olive/5"
          : "border-warm-200 bg-warm-50")
      }
    >
      <div className="font-mono text-[9px] uppercase tracking-wider text-warm-500">
        {label}
      </div>
      <div
        className={
          "font-serif text-base font-normal " +
          (n > 0 ? "text-slate" : "text-warm-400")
        }
      >
        {n}
      </div>
    </div>
  );
}
