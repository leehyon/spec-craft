// app/routes/api.aspice.generate-tests.ts
// POST /api/aspice/generate-tests
// 入参: { projectId, swrsIds?: string[] }  // 不传 = 用所有 status=Accepted 的 SWRS
import type { ActionFunction } from "@remix-run/node";
import { json } from "@remix-run/node";
import { requireProjectAccess } from "~/utils/auth.server";
import { db } from "~/utils/db.server";
import { callLlmForJsonArray, createWithRefId, type LlmJsonItem } from "~/utils/aspice/llm.server";
import { SYSTEM_GENERATE_TESTS } from "~/utils/aspice/prompts.server";
import { TestCasesLlmSchema } from "~/utils/aspice/schemas";

export const action: ActionFunction = async ({ request }) => {
  if (request.method !== "POST") {
    return json({ ok: false, error: "Method Not Allowed" }, { status: 405 });
  }

  const body = (await request.json().catch(() => null)) as {
    projectId?: string;
    swrsIds?: string[];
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
    console.error("[api.aspice.generate-tests] auth failed:", msg);
    return json(
      { ok: false, error: `权限检查失败：${msg}` },
      { status: 500 },
    );
  }

  const where = body.swrsIds && body.swrsIds.length > 0
    ? { projectId: project.id, refId: { in: body.swrsIds } }
    : { projectId: project.id, status: "Accepted" };

  const sourceSwrs = await db.swrsItem.findMany({ where, orderBy: { refId: "asc" } });

  if (sourceSwrs.length === 0) {
    return json({ ok: false, error: "没有可生成测试的 SWRS（先派生并 Accept SWRS）" }, { status: 400 });
  }

  const swrsJson = sourceSwrs.map((s) => ({
    refId: s.refId,
    statement: s.statement,
    category: s.category,
    parentSrsId: s.parentSrsId,
    softwareBoundary: s.softwareBoundary,
    rationale: s.rationale,
    verificationMethod: s.verificationMethod,
  }));

  const userText = `从以下 SWRS Working Set 生成 Test Cases：

${JSON.stringify(swrsJson, null, 2)}

约束：
- 每条 SWRS 至少生成 1 条测试（推荐 2 条：Unit + Integration）
- testType 必须是：Unit | Integration | System | Acceptance | Regression
- precondition / expectedResult 字段必填
- 严格 JSON 数组`;

  let raw: LlmJsonItem[];
  try {
    raw = await callLlmForJsonArray({
      projectId: project.id,
      runType: "generate_tests",
      systemPrompt: SYSTEM_GENERATE_TESTS,
      userPrompt: userText,
      schema: TestCasesLlmSchema,
      promptSummary: `generate tests from ${sourceSwrs.length} SWRS`,
      inputSnapshot: JSON.stringify({ swrsCount: sourceSwrs.length }),
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error("[api.aspice.generate-tests] LLM call failed:", msg);
    return json(
      { ok: false, error: `AI 提取失败：${msg}` },
      { status: 502 },
    );
  }

  const swrsIdMap = new Map(sourceSwrs.map((s) => [s.refId, s.id]));

  const items: LlmJsonItem[] = [];
  try {
    for (const row of raw) {
      const title = String(row.title || row.statement || "");
      if (!title) continue;
      const parentSwrsId =
        typeof row.parentSwrsRef === "string" ? swrsIdMap.get(row.parentSwrsRef) ?? null : null;
      const created = await createWithRefId("TC", project.id, (refId) =>
        db.testCase.create({
        data: {
          projectId: project.id,
          refId,
          title,
          testType: String(row.testType || "Unit"),
          parentSwrsId,
          precondition: row.precondition ? String(row.precondition) : null,
          steps: JSON.stringify(row.steps ?? []),
          expectedResult: String(row.expectedResult || ""),
          status: String(row.status || "Draft"),
        },
      })
      );
      items.push({
        id: created.id,
        refId: created.refId,
        title: created.title,
        testType: created.testType,
        parentSwrsId: created.parentSwrsId,
        precondition: created.precondition,
        expectedResult: created.expectedResult,
        status: created.status,
      });
    }
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error("[api.aspice.generate-tests] DB persist failed:", msg);
    return json(
      { ok: false, error: `LLM 已生成 ${raw.length} 条测试但保存失败：${msg}` },
      { status: 500 },
    );
  }

  return json({ ok: true, items });
};
