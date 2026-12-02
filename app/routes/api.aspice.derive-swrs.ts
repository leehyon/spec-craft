// app/routes/api.aspice.derive-swrs.ts
// POST /api/aspice/derive-swrs
// 入参: { projectId, srsIds?: string[] }  // 不传 = 用所有 status=Accepted 的 SRS
import type { ActionFunction } from "@remix-run/node";
import { json } from "@remix-run/node";
import { requireProjectAccess } from "~/utils/auth.server";
import { db } from "~/utils/db.server";
import { callLlmForJsonArray, createWithRefId, type LlmJsonItem } from "~/utils/aspice/llm.server";
import { SYSTEM_DERIVE_SWRS } from "~/utils/aspice/prompts.server";
import { SwrsItemsLlmSchema } from "~/utils/aspice/schemas";

export const action: ActionFunction = async ({ request }) => {
  if (request.method !== "POST") {
    return json({ ok: false, error: "Method Not Allowed" }, { status: 405 });
  }

  const body = (await request.json().catch(() => null)) as {
    projectId?: string;
    srsIds?: string[];
  } | null;
  if (!body?.projectId) {
    return json({ ok: false, error: "缺少 projectId" }, { status: 400 });
  }

  let project: Awaited<ReturnType<typeof requireProjectAccess>>["project"];
  try {
    const result = await requireProjectAccess(request, body.projectId, "write");
    project = result.project;
  } catch (e) {
    if (e instanceof Response) throw e;
    const msg = e instanceof Error ? e.message : String(e);
    console.error("[api.aspice.derive-swrs] auth failed:", msg);
    return json(
      { ok: false, error: `权限检查失败：${msg}` },
      { status: 500 },
    );
  }

  // 拉取源 SRS（按 refId 或全部 Accepted）
  const where = body.srsIds && body.srsIds.length > 0
    ? { projectId: project.id, refId: { in: body.srsIds } }
    : { projectId: project.id, status: "Accepted" };

  const sourceSrs = await db.srsItem.findMany({ where, orderBy: { refId: "asc" } });

  if (sourceSrs.length === 0) {
    return json({ ok: false, error: "没有可派生的 SRS（先派生并 Accept SRS）" }, { status: 400 });
  }

  const srsJson = sourceSrs.map((s) => ({
    refId: s.refId,
    statement: s.statement,
    category: s.category,
    parentCrsId: s.parentCrsId,
    derived: s.derived,
    rationale: s.rationale,
    verificationMethod: s.verificationMethod,
  }));

  const userText = `从以下 SRS Working Set 派生 SWRS：

${JSON.stringify(srsJson, null, 2)}

约束：
- 一条 SWRS 应至少 trace 到一条 SRS（parentSrsId 必填）
- softwareBoundary 必须是：Application | Middleware | Driver | HAL | OS | Bootloader | Calibration | Communication | Diagnostic
- 严格 JSON 数组`;

  let raw: LlmJsonItem[];
  try {
    raw = await callLlmForJsonArray({
      projectId: project.id,
      runType: "derive_swrs",
      systemPrompt: SYSTEM_DERIVE_SWRS,
      userPrompt: userText,
      schema: SwrsItemsLlmSchema,
      promptSummary: `derive SWRS from ${sourceSrs.length} SRS`,
      inputSnapshot: JSON.stringify({ srsCount: sourceSrs.length }),
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error("[api.aspice.derive-swrs] LLM call failed:", msg);
    return json(
      { ok: false, error: `AI 提取失败：${msg}` },
      { status: 502 },
    );
  }

  // 建立 SRS refId -> SrsItem.id 映射
  const srsIdMap = new Map(sourceSrs.map((s) => [s.refId, s.id]));

  const items: LlmJsonItem[] = [];
  try {
    for (const row of raw) {
      if (!row.statement || typeof row.statement !== "string") continue;
      const parentSrsId =
        typeof row.parentSrsRef === "string" ? srsIdMap.get(row.parentSrsRef) ?? null : null;
      const created = await createWithRefId("SWRS", project.id, (refId) =>
        db.swrsItem.create({
        data: {
          projectId: project.id,
          refId,
          statement: String(row.statement),
          category: String(row.category),
          parentSrsId,
          softwareBoundary: String(row.softwareBoundary || "Application"),
          derived: String(row.derived || "Yes"),
          rationale: String(row.rationale || ""),
          verificationMethod: String(row.verificationMethod || "Test"),
          status: String(row.status || "Draft"),
          issue: row.issue ? String(row.issue) : null,
        },
      })
      );
      items.push({
        id: created.id,
        refId: created.refId,
        statement: created.statement,
        category: created.category,
        parentSrsId: created.parentSrsId,
        softwareBoundary: created.softwareBoundary,
        derived: created.derived,
        rationale: created.rationale,
        verificationMethod: created.verificationMethod,
        status: created.status,
        issue: created.issue,
      });
    }
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error("[api.aspice.derive-swrs] DB persist failed:", msg);
    return json(
      { ok: false, error: `LLM 已生成 ${raw.length} 条 SWRS 但保存失败：${msg}` },
      { status: 500 },
    );
  }

  return json({ ok: true, items });
};
