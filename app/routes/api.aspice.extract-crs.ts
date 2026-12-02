// app/routes/api.aspice.extract-crs.ts
// POST /api/aspice/extract-crs
// 入参: { projectId, sourceText }
// 权限: write
// 出参: { ok: true, items: [...], runId }
import type { ActionFunction } from "@remix-run/node";
import { json } from "@remix-run/node";
import { requireProjectAccess } from "~/utils/auth.server";
import { db } from "~/utils/db.server";
import { callLlmForJsonArray, createWithRefId, type LlmJsonItem } from "~/utils/aspice/llm.server";
import { SYSTEM_EXTRACT_CRS } from "~/utils/aspice/prompts.server";
import { CrsItemsLlmSchema } from "~/utils/aspice/schemas";

export const action: ActionFunction = async ({ request }) => {
  if (request.method !== "POST") {
    return json({ ok: false, error: "Method Not Allowed" }, { status: 405 });
  }

  const body = (await request.json().catch(() => null)) as {
    projectId?: string;
    sourceText?: string;
  } | null;
  if (!body?.projectId || typeof body.sourceText !== "string") {
    return json({ ok: false, error: "缺少 projectId 或 sourceText" }, { status: 400 });
  }
  if (body.sourceText.trim().length === 0) {
    return json({ ok: false, error: "源文本为空" }, { status: 400 });
  }

  let project: Awaited<ReturnType<typeof requireProjectAccess>>["project"];
  try {
    const result = await requireProjectAccess(request, body.projectId, "write");
    project = result.project;
  } catch (e) {
    // requireProjectAccess 可能因为项目不存在 / 没权限 / DB 错误而 throw
    if (e instanceof Response) throw e; // Remix Response 直接抛（404 / 403 路由用）
    const msg = e instanceof Error ? e.message : String(e);
    console.error("[api.aspice.extract-crs] auth failed:", msg);
    return json(
      { ok: false, error: `权限检查失败：${msg}` },
      { status: 500 },
    );
  }

  const userText = `从以下客户需求文档中提取 Customer Requirements：

"""
${body.sourceText.slice(0, 50_000)}
"""

约束：
- 全部用中文 shall 语句
- 至少提取 3 条；如果文档极短，按实际可提取数量返回
- 严格 JSON 数组，不要任何前言或 markdown 包裹`;

  let raw: LlmJsonItem[];
  try {
    raw = await callLlmForJsonArray({
      projectId: project.id,
      runType: "extract_crs",
      systemPrompt: SYSTEM_EXTRACT_CRS,
      userPrompt: userText,
      schema: CrsItemsLlmSchema,
      promptSummary: `extract CRS from ${body.sourceText.length} chars`,
      inputSnapshot: JSON.stringify({ length: body.sourceText.length }),
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error("[api.aspice.extract-crs] LLM call failed:", msg);
    return json(
      {
        ok: false,
        error: `AI 提取失败：${msg}`,
      },
      { status: 502 },
    );
  }

  // 持久化：分配 refId + insert（带 race-condition retry）
  // 注意：zod 校验已保证 category / priority / statement 必填且有效。
  // 这里 String() 兜底仅防 schema 升级留漏洞，理论上不会触发。
  const items: LlmJsonItem[] = [];
  try {
  for (const row of raw) {
    if (!row.statement || typeof row.statement !== "string") continue;
    const created = await createWithRefId("CRS", project.id, (refId) =>
      db.crsItem.create({
        data: {
          projectId: project.id,
          refId,
          statement: String(row.statement),
          category: String(row.category),
          sourceRef: row.sourceRef ? String(row.sourceRef) : null,
          rationale: row.rationale ? String(row.rationale) : null,
          priority: String(row.priority),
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
      sourceRef: created.sourceRef,
      rationale: created.rationale,
      priority: created.priority,
      status: created.status,
      issue: created.issue,
    });
  }
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error("[api.aspice.extract-crs] DB persist failed:", msg);
    return json(
      {
        ok: false,
        error: `LLM 已生成 ${raw.length} 条但保存失败：${msg}`,
      },
      { status: 500 },
    );
  }

  return json({ ok: true, items });
};
