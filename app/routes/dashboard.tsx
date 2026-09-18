import { json } from "@remix-run/node";
import { useLoaderData, Link, useSearchParams } from "@remix-run/react";
import { requireUserId } from "~/utils/auth.server";
import { db } from "~/utils/db.server";
import type { LoaderFunction } from "@remix-run/node";

type LoaderData = {
  projects: Array<{
    id: string;
    name: string;
    description: string | null;
    createdAt: string;
    updatedAt: string;
  }>;
};

export const loader: LoaderFunction = async ({ request }) => {
  const userId = await requireUserId(request);

  const projects = await db.project.findMany({
    where: { userId },
    orderBy: { updatedAt: "desc" },
    select: {
      id: true,
      name: true,
      description: true,
      createdAt: true,
      updatedAt: true,
    },
  });

  return json<LoaderData>({
    projects: projects.map((project) => ({
      ...project,
      createdAt: project.createdAt.toISOString(),
      updatedAt: project.updatedAt.toISOString(),
    })),
  });
};

export default function Dashboard() {
  const { projects } = useLoaderData<LoaderData>();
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
      <div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-6 border-b border-warm-300 pb-8">
        <div className="space-y-2">
          <div className="font-mono text-xs uppercase tracking-widest text-warm-500 flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-clay"></span>
            <span>Workspace</span>
          </div>
          <h1 className="font-serif text-4xl sm:text-5xl font-normal text-slate">
            项目控制台
          </h1>
          <p className="text-sm text-warm-700 font-sans">
            当前共有 {projects.length} 个活跃需求工程，随时载入与分析。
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

      {projects.length === 0 ? (
        <div className="rounded-xl border border-dashed border-warm-300 bg-paper py-16 px-6 text-center space-y-5">
          <div className="mx-auto w-14 h-14 rounded-full border border-warm-300 bg-warm-100 flex items-center justify-center text-warm-500 font-mono text-sm">
            00
          </div>
          <div className="space-y-2">
            <h3 className="font-serif text-xl font-medium text-slate">暂无需求工程</h3>
            <p className="text-sm text-warm-700 font-sans max-w-md mx-auto">
              创建您的首个工程，录入需求文档后将自动生成用户故事、实体与数据库架构。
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
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
          {projects.map((project, i) => (
            <Link
              key={project.id}
              to={`/projects/${project.id}`}
              className="group rounded-xl border border-warm-300 bg-paper hover:border-warm-400 hover:shadow-warm transition-all duration-200 flex flex-col justify-between overflow-hidden p-7"
            >
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs text-clay font-medium">
                    #{String(i + 1).padStart(2, "0")}
                  </span>
                  <span className="font-mono text-xs text-warm-500 uppercase tracking-wider px-2.5 py-0.5 rounded-full border border-warm-200 bg-warm-50">
                    Project
                  </span>
                </div>

                <div className="space-y-2">
                  <h2 className="font-serif text-xl font-medium text-slate group-hover:text-clay-dark transition-colors line-clamp-1">
                    {project.name}
                  </h2>
                  <p className="text-sm text-warm-700 font-sans line-clamp-2 leading-relaxed">
                    {project.description || "暂无项目描述信息"}
                  </p>
                </div>
              </div>

              <div className="pt-5 mt-6 border-t border-warm-200 flex items-center justify-between text-xs font-mono text-warm-500">
                <span>
                  {new Date(project.updatedAt).toLocaleDateString("zh-CN", {
                    year: "numeric",
                    month: "2-digit",
                    day: "2-digit",
                  })}
                </span>
                <span className="text-slate group-hover:translate-x-1.5 transition-transform text-xs">
                  进入工程 →
                </span>
              </div>
            </Link>
          ))}
        </div>
      )}
      </div>
    </div>
  );
}