// app/routes/api.aspice.derive-srs.ts
// POST /api/aspice/derive-srs
// 入参: { projectId, crsIds?: string[] }  // 不传 = 用所有 status=Accepted 的 CRS
import type { ActionFunction } from "@remix-run/node";
import { json } from "@remix-run/node";
import { requireProjectAccess } from "~/utils/auth.server";
import { db } from "~/utils/db.server";
import { callLlmForJsonArray, createWithRefId, type LlmJsonItem } from "~/utils/aspice/llm.server";
import { SYSTEM_DERIVE_SRS } from "~/utils/aspice/prompts.server";
import { SrsItemsLlmSchema } from "~/utils/aspice/schemas";

export const action: ActionFunction = async ({ request }) => {
  if (request.method !== "POST") {
    return json({ ok: false, error: "Method Not Allowed" }, { status: 405 });
  }

  const body = (await request.json().catch(() => null)) as {
    projectId?: string;
    crsIds?: string[];
  } | null;
  if (!body?.projectId) {
    return json({ ok: false, error: "缺少 projectId" }, { status: 400 });
  }

  // 权限检查（带 try/catch 把意外错误转 JSON）
  let project: Awaited<ReturnType<typeof requireProjectAccess>>["project"];
  try {
    const result = await requireProjectAccess(request, body.projectId, "write");
    project = result.project;
  } catch (e) {
    if (e instanceof Response) throw e;
    const msg = e instanceof Error ? e.message : String(e);
    console.error("[api.aspice.derive-srs] auth failed:", msg);
    return json(
      { ok: false, error: `权限检查失败：${msg}` },
      { status: 500 },
    );
  }

  // 拉取源 CRS（按 refId 或全部 Accepted）
  const where = body.crsIds && body.crsIds.length > 0
    ? { projectId: project.id, refId: { in: body.crsIds } }
    : { projectId: project.id, status: "Accepted" };

  const sourceCrs = await db.crsItem.findMany({ where, orderBy: { refId: "asc" } });

  if (sourceCrs.length === 0) {
    return json({ ok: false, error: "没有可派生的 CRS（先抽取并 Accept CRS）" }, { status: 400 });
  }

  const crsJson = sourceCrs.map((c) => ({
    refId: c.refId,
    statement: c.statement,
    category: c.category,
    sourceRef: c.sourceRef,
    rationale: c.rationale,
    priority: c.priority,
  }));

  const userText = `从以下 CRS Working Set 派生 SRS：

${JSON.stringify(crsJson, null, 2)}

约束：
- 一条 SRS 应至少 trace 到一条 CRS（parentCrsId 必填）
- verificationMethod 优先用 Test，无法确定则 Unknown
- 严格 JSON 数组`;

  // LLM 调用
  let raw: LlmJsonItem[];
  try {
    raw = await callLlmForJsonArray({
      projectId: project.id,
      runType: "derive_srs",
      systemPrompt: SYSTEM_DERIVE_SRS,
      userPrompt: userText,
      schema: SrsItemsLlmSchema,
      promptSummary: `derive SRS from ${sourceCrs.length} CRS`,
      inputSnapshot: JSON.stringify({ crsCount: sourceCrs.length }),
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error("[api.aspice.derive-srs] LLM call failed:", msg);
    return json(
      { ok: false, error: `AI 提取失败：${msg}` },
      { status: 502 },
    );
  }

  // 建立 CRS refId -> CrsItem.id 映射
  const crsIdMap = new Map(sourceCrs.map((c) => [c.refId, c.id]));

  // 持久化（带 try/catch 把 DB 错误转 JSON）
  const items: LlmJsonItem[] = [];
  try {
    for (const row of raw) {
      if (!row.statement || typeof row.statement !== "string") continue;
      const parentCrsId =
        typeof row.parentCrsRef === "string" ? crsIdMap.get(row.parentCrsRef) ?? null : null;
      const created = await createWithRefId("SRS", project.id, (refId) =>
        db.srsItem.create({
        data: {
          projectId: project.id,
          refId,
          statement: String(row.statement),
          category: String(row.category),
          parentCrsId,
          derived: String(row.derived || "Yes"),
          rationale: String(row.rationale || ""),
          verificationMethod: String(row.verificationMethod || "Unknown"),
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
        parentCrsId: created.parentCrsId,
        derived: created.derived,
        rationale: created.rationale,
        verificationMethod: created.verificationMethod,
        status: created.status,
        issue: created.issue,
      });
    }
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error("[api.aspice.derive-srs] DB persist failed:", msg);
    return json(
      { ok: false, error: `LLM 已生成 ${raw.length} 条 SRS 但保存失败：${msg}` },
      { status: 500 },
    );
  }

  return json({ ok: true, items });
};
