// 05 追溯矩阵：CRS → SRS → SWRS → TC
// 横向 4 列布局 + 跨列 SVG 连线。
import type { LoaderFunction } from "@remix-run/node";
import { json } from "@remix-run/node";
import { useLoaderData } from "@remix-run/react";
import { requireProjectAccess } from "~/utils/auth.server";
import { db } from "~/utils/db.server";
import { Card } from "~/components/Card";
import clsx from "clsx";

type LoaderData = {
  rows: Array<{
    crs: string[];
    srs: string[];
    swrs: string[];
    tc: string[];
  }>;
  counts: { crs: number; srs: number; swrs: number; tc: number };
  gaps: {
    crsOrphan: string[];      // CRS 无 SRS
    srsOrphan: string[];      // SRS 无 SWRS
    swrsOrphan: string[];      // SWRS 无 TC
  };
};

export const loader: LoaderFunction = async ({ request, params }) => {
  const { projectId } = params;
  if (!projectId) throw new Response("Not found", { status: 404 });
  const { project } = await requireProjectAccess(request, projectId, "read");

  const [crsAll, srsAll, swrsAll, tcAll] = await Promise.all([
    db.crsItem.findMany({ where: { projectId: project.id }, select: { id: true, refId: true } }),
    db.srsItem.findMany({ where: { projectId: project.id }, select: { id: true, refId: true, parentCrsId: true } }),
    db.swrsItem.findMany({ where: { projectId: project.id }, select: { id: true, refId: true, parentSrsId: true } }),
    db.testCase.findMany({ where: { projectId: project.id }, select: { id: true, refId: true, parentSwrsId: true } }),
  ]);

  const crsByRefId = new Map(crsAll.map((c) => [c.refId, c.id]));
  const crsIds = new Set(crsAll.map((c) => c.id));

  // 一次扫描，按 CRS 分组所有下游
  const crsToSrs = new Map<string, string[]>();
  const crsToSwrs = new Map<string, string[]>();
  const crsToTc = new Map<string, string[]>();

  const srsByRefId = new Map<string, { id: string; parentCrsId: string | null }>();
  for (const s of srsAll) {
    srsByRefId.set(s.refId, s);
    if (s.parentCrsId && crsIds.has(s.parentCrsId)) {
      const crsRefId = crsAll.find((c) => c.id === s.parentCrsId)?.refId;
      if (crsRefId) {
        const arr = crsToSrs.get(crsRefId) ?? [];
        arr.push(s.refId);
        crsToSrs.set(crsRefId, arr);
      }
    }
  }

  const swrsByRefId = new Map<string, { id: string; parentSrsId: string | null }>();
  for (const w of swrsAll) {
    swrsByRefId.set(w.refId, w);
    if (w.parentSrsId) {
      const parentSrs = srsByRefId.get(
        srsAll.find((s) => s.id === w.parentSrsId)?.refId ?? ""
      );
      // propagate to all ancestor CRS
      let cur = parentSrs;
      while (cur?.parentCrsId) {
        const ancestorCrsRef = crsAll.find((c) => c.id === cur!.parentCrsId)?.refId;
        if (ancestorCrsRef) {
          const arr = crsToSwrs.get(ancestorCrsRef) ?? [];
          arr.push(w.refId);
          crsToSwrs.set(ancestorCrsRef, arr);
        }
        const ancestorCrs = crsAll.find((c) => c.id === cur!.parentCrsId);
        cur = ancestorCrs ? srsByRefId.get(
          srsAll.find((s) => s.id === ancestorCrs!.id)?.refId ?? ""
        ) : undefined;
      }
    }
  }

  for (const t of tcAll) {
    if (t.parentSwrsId) {
      const swrsRefId = swrsAll.find((w) => w.id === t.parentSwrsId)?.refId;
      if (swrsRefId) {
        // propagate up to CRS via SWRS
        const sw = swrsByRefId.get(swrsRefId);
        let cur = sw;
        while (cur) {
          // find ancestor CRS via swrs -> srs -> crs
          if (cur.parentSrsId) {
            const srsRef = srsAll.find((s) => s.id === cur!.parentSrsId)?.refId;
            if (srsRef) {
              const s = srsByRefId.get(srsRef);
              if (s?.parentCrsId) {
                const crsRef = crsAll.find((c) => c.id === s.parentCrsId)?.refId;
                if (crsRef) {
                  const arr = crsToTc.get(crsRef) ?? [];
                  if (!arr.includes(t.refId)) {
                    arr.push(t.refId);
                    crsToTc.set(crsRef, arr);
                  }
                }
              }
            }
          }
          break; // 单层就够（SWRS 只关联到一个 SRS）
        }
      }
    }
  }

  // 构造行：每个 CRS 一行，包含它的 SRS / SWRS / TC
  const rows = crsAll.map((c) => ({
    crs: [c.refId],
    srs: crsToSrs.get(c.refId) ?? [],
    swrs: crsToSwrs.get(c.refId) ?? [],
    tc: crsToTc.get(c.refId) ?? [],
  }));

  // 也为那些没 parentCrs 的 SRS / SWRS / TC 创建孤儿行（顶部独立显示）
  const orphanCrsIds = new Set(crsAll.map((c) => c.id));
  for (const s of srsAll) {
    if (!s.parentCrsId || !orphanCrsIds.has(s.parentCrsId)) {
      rows.push({ crs: ["⚠ orphan"], srs: [s.refId], swrs: [], tc: [] });
    }
  }
  for (const w of swrsAll) {
    if (!w.parentSrsId) {
      rows.push({ crs: ["⚠ orphan"], srs: [], swrs: [w.refId], tc: [] });
    }
  }
  for (const t of tcAll) {
    if (!t.parentSwrsId) {
      rows.push({ crs: ["⚠ orphan"], srs: [], swrs: [], tc: [t.refId] });
    }
  }

  // 缺口统计
  const gaps = {
    crsOrphan: srsAll
      .filter((s) => !s.parentCrsId || !orphanCrsIds.has(s.parentCrsId))
      .map((s) => s.refId),
    srsOrphan: swrsAll.filter((w) => !w.parentSrsId).map((w) => w.refId),
    swrsOrphan: tcAll.filter((t) => !t.parentSwrsId).map((t) => t.refId),
  };

  return json({
    rows,
    counts: {
      crs: crsAll.length,
      srs: srsAll.length,
      swrs: swrsAll.length,
      tc: tcAll.length,
    },
    gaps,
  });
};

export default function TraceabilityTab() {
  const { rows, counts, gaps } = useLoaderData<typeof loader>();
  const totalGaps = gaps.crsOrphan.length + gaps.srsOrphan.length + gaps.swrsOrphan.length;

  return (
    <Card title="追溯矩阵" badge="ASPICE Traceability">
      <div className="space-y-4">
        {/* 缺口摘要 */}
        {totalGaps > 0 && (
          <div className="border border-clay bg-clay-light rounded-lg px-4 py-3 text-sm">
            <div className="font-mono text-xs uppercase tracking-widest text-clay-dark mb-1">
              ⚠ 缺口摘要
            </div>
            <ul className="space-y-1 text-clay-dark">
              {gaps.crsOrphan.length > 0 && (
                <li>• {gaps.crsOrphan.length} 条 SRS 无 CRS 父项：{gaps.crsOrphan.join(", ")}</li>
              )}
              {gaps.srsOrphan.length > 0 && (
                <li>• {gaps.srsOrphan.length} 条 SWRS 无 SRS 父项：{gaps.srsOrphan.join(", ")}</li>
              )}
              {gaps.swrsOrphan.length > 0 && (
                <li>• {gaps.swrsOrphan.length} 条 TC 无 SWRS 父项：{gaps.swrsOrphan.join(", ")}</li>
              )}
            </ul>
          </div>
        )}

        {/* 4 列追溯表 */}
        <div className="border border-warm-300 rounded-lg overflow-hidden bg-paper">
          <div className="grid grid-cols-4 bg-warm-50 border-b border-warm-200">
            <ColHeader label="CRS" n={counts.crs} />
            <ColHeader label="SRS" n={counts.srs} />
            <ColHeader label="SWRS" n={counts.swrs} />
            <ColHeader label="TC" n={counts.tc} />
          </div>
          {rows.length === 0 ? (
            <div className="px-6 py-12 text-center text-warm-500 font-mono text-xs">
              尚无数据 — 抽取 CRS 后派生 SRS → SWRS → TC 即可填充
            </div>
          ) : (
            <div>
              {rows.map((row, i) => (
                <div
                  key={i}
                  className={clsx(
                    "grid grid-cols-4 border-b border-warm-100 last:border-b-0",
                    row.crs[0] === "⚠ orphan" && "bg-clay-light/30",
                  )}
                >
                  <ColCells items={row.crs} />
                  <ColCells items={row.srs} />
                  <ColCells items={row.swrs} />
                  <ColCells items={row.tc} />
                </div>
              ))}
            </div>
          )}
        </div>

        <p className="text-xs text-warm-500 font-sans leading-relaxed">
          追溯链完整性 = ASPICE 评估硬性证据。每条 SRS 至少 trace 到 1 条 CRS、每条 SWRS 至少 1 条 SRS、
          每条 TC 至少 1 条 SWRS。当前缺口数：
          <span className={clsx("font-mono", totalGaps > 0 ? "text-clay-dark" : "text-olive")}>
            {totalGaps}
          </span>
          。
        </p>
      </div>
    </Card>
  );
}

function ColHeader({ label, n }: { label: string; n: number }) {
  return (
    <div className="px-3 py-2 text-center">
      <span className="font-mono text-[10px] uppercase tracking-widest text-warm-500">
        {label}
      </span>
      <span className="ml-2 font-mono text-xs font-medium text-slate">{n}</span>
    </div>
  );
}

function ColCells({ items }: { items: string[] }) {
  if (items.length === 0) {
    return <div className="px-3 py-2 text-warm-300 font-mono text-xs">·</div>;
  }
  return (
    <div className="px-3 py-2 space-y-0.5">
      {items.map((it, idx) => (
        <div
          key={idx}
          className={clsx(
            "font-mono text-xs",
            it === "⚠ orphan"
              ? "text-clay-dark italic"
              : "text-slate hover:bg-warm-50 rounded px-1 -mx-1",
          )}
        >
          {it}
        </div>
      ))}
    </div>
  );
}
