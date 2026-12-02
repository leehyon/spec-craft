// app/utils/aspice/llm.server.ts
// ASPICE 流程的 LLM 调用封装：
//   - 用 system prompt 调 openai.server.complete()
//   - 强制 JSON 输出
//   - zod schema 校验字段 / 枚举 / 长度
//   - 自动写 AiRun 审计行（含 soft warning）
//   - 自动分配 refId (CRS-0001, SRS-0001, ...) 续号
import { z } from "zod";
import { db } from "~/utils/db.server";
import { complete as llmComplete } from "~/utils/openai.server";
import { checkSoftWarnings, formatZodError } from "./schemas";

export type RunType = "extract_crs" | "derive_srs" | "derive_swrs" | "generate_tests";

export type LlmJsonItem = Record<string, unknown> & { refId?: string };

/**
 * 调用 LLM 拿 JSON 数组，zod schema 校验字段，并写 AiRun 审计行。
 * 返回数组；parse / validate 失败时抛错（route 层会捕获并 502）。
 */
export async function callLlmForJsonArray<T>(opts: {
  projectId: string;
  runType: RunType;
  systemPrompt: string;
  userPrompt: string;
  /** zod array schema，用于字段校验 */
  schema: z.ZodType<T[]>;
  /** 用于 prompt 摘要的简短描述（不存完整 prompt） */
  promptSummary: string;
  /** 用于审计的输入快照（JSON 字符串，长度自己控制） */
  inputSnapshot: string;
}): Promise<T[]> {
  // 写 AiRun (running)
  const run = await db.aiRun.create({
    data: {
      projectId: opts.projectId,
      runType: opts.runType,
      promptSummary: opts.promptSummary,
      inputSnapshot: opts.inputSnapshot,
      modelName: process.env.AI_MODEL || "unknown",
      status: "running",
    },
  });

  let text = "";
  try {
    text = await llmComplete({
      system: opts.systemPrompt,
      userText: opts.userPrompt,
      // 给足够 output budget，避免 reasoning 模式下正文被截断
      maxTokens: 32_768,
    });
    const rawItems = parseJsonArray(text);

    // zod 字段校验（第二个 < 0 才走 object fallback 的情况已被 parseJsonArray 兜底）
    const validation = opts.schema.safeParse(rawItems);
    if (!validation.success) {
      const msg = formatZodError(validation.error, rawItems);
      throw new ValidationError(msg, rawItems);
    }

    // soft warnings (statement > 2000 chars, etc.)
    const softWarns = checkSoftWarnings(rawItems);

    await db.aiRun.update({
      where: { id: run.id },
      data: {
        status: "success",
        finishedAt: new Date(),
        outputSummary: `parsed ${validation.data.length} item(s)`,
        validationWarn: softWarns.length > 0 ? JSON.stringify(softWarns) : null,
      },
    });
    return validation.data;
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    const isValidation = error instanceof ValidationError;
    const diagnostic =
      msg +
      `\n\n[LLM output length: ${text.length}]` +
      `\n[LLM output preview]: ${text.slice(0, 800)}` +
      (isValidation ? `\n[Raw items]: ${JSON.stringify(error.rawItems).slice(0, 800)}` : "");
    try {
      await db.aiRun.update({
        where: { id: run.id },
        data: {
          status: "failed",
          finishedAt: new Date(),
          errorMessage: diagnostic.slice(0, 2000),
        },
      });
    } catch (auditErr) {
      console.error("[callLlmForJsonArray] failed to write audit:", auditErr);
      // 即使 audit 写不进去，也要把原 error 抛出去
    }
    throw error;
  }
}

/**
 * 校验失败专用 Error。带 rawItems 字段以便 route 层错误展示。
 */
export class ValidationError extends Error {
  constructor(message: string, public rawItems: unknown[]) {
    super(message);
    this.name = "ValidationError";
  }
}

/**
 * 从 LLM 输出文本中提取 JSON 数组。
 * 容忍：前后多余的 ``` 包裹 / 换行 / markdown 标记。
 */
function parseJsonArray(text: string): LlmJsonItem[] {
  // 1) 去掉 markdown code fence + 前后空白
  let cleaned = text
    .replace(/^\s*```(?:json)?\s*/i, "")
    .replace(/```\s*$/i, "")
    .trim();

  // 2) 去掉 LLM 常见的"前言"段落（首段中文 / 英文自然语言, 直到第一个 [ 或 {）
  //    只在确实找不到 [ 时才用这个 fallback
  const arrayStartIdx = cleaned.indexOf("[");
  const objectStartIdx = cleaned.indexOf("{");
  if (arrayStartIdx < 0 && objectStartIdx >= 0) {
    // LLM 只输出了 {...}，剪掉前言（截至第一个 {）
    cleaned = cleaned.slice(objectStartIdx);
  } else if (arrayStartIdx > 0 && (objectStartIdx < 0 || arrayStartIdx < objectStartIdx)) {
    // LLM 在 [ 之前有自然语言，剪掉
    cleaned = cleaned.slice(arrayStartIdx);
  }

  // 3) 尝试整段 JSON.parse
  try {
    const obj = JSON.parse(cleaned);
    if (Array.isArray(obj)) return obj as LlmJsonItem[];
    if (obj && Array.isArray((obj as { items?: unknown[] }).items)) {
      return (obj as { items: LlmJsonItem[] }).items;
    }
  } catch {
    /* fallback to slice strategy */
  }

  // 4) 兜底：找第一个 [ 到最后一个 ] 的子串
  const start = cleaned.indexOf("[");
  const end = cleaned.lastIndexOf("]");
  if (start >= 0 && end > start) {
    const slice = cleaned.slice(start, end + 1);
    try {
      const obj = JSON.parse(slice);
      if (Array.isArray(obj)) return obj as LlmJsonItem[];
    } catch {
      /* continue to object fallback */
    }
  }

  // 5) 兜底：找第一个 { 到最后一个 }（object 内含数组）
  const objStart = cleaned.indexOf("{");
  const objEnd = cleaned.lastIndexOf("}");
  if (objStart >= 0 && objEnd > objStart) {
    const slice = cleaned.slice(objStart, objEnd + 1);
    try {
      const obj = JSON.parse(slice);
      if (Array.isArray(obj)) return obj as LlmJsonItem[];
      if (obj && Array.isArray((obj as { items?: unknown[] }).items)) {
        return (obj as { items: LlmJsonItem[] }).items;
      }
    } catch {
      /* fall through */
    }
  }

  // 抛错时附上原文前 500 字符便于排查
  const preview = text.replace(/\s+/g, " ").slice(0, 500);
  throw new Error(
    `LLM 输出无法解析为 JSON 数组（输出长度 ${text.length}）：${preview}`,
  );
}

/**
 * 给指定层级生成下一个 refId（CRS-0001 / SRS-0001 / ...）。
 * 读取已有最大序号 +1，确保跨 API 调用不冲突。
 */
export async function nextRefId(
  projectId: string,
  prefix: "CRS" | "SRS" | "SWRS" | "TC" | "OI"
): Promise<string> {
  // 不同层级查不同表
  const tableMap: Record<string, "crsItems" | "srsItems" | "swrsItems" | "testCases" | "openIssues"> = {
    CRS: "crsItems",
    SRS: "srsItems",
    SWRS: "swrsItems",
    TC: "testCases",
    OI: "openIssues",
  };
  const relation = tableMap[prefix];

  const items = await db.project.findUnique({
    where: { id: projectId },
    select: {
      [relation]: { select: { refId: true } },
    } as Record<string, true>,
  });

  const refs = ((items as unknown as Record<string, Array<{ refId: string }>>)[relation]) || [];
  let max = 0;
  for (const r of refs) {
    const m = r.refId.match(new RegExp(`^${prefix}-(\\d+)$`));
    if (m) {
      const n = parseInt(m[1], 10);
      if (n > max) max = n;
    }
  }
  return `${prefix}-${String(max + 1).padStart(4, "0")}`;
}


// ============================================================================
// createWithRefId: insert one row with auto-retry on refId collision
// ============================================================================
// Why: with composite unique (projectId, refId), concurrent extracts may pick
// the same refId before either insert commits. Naive insert throws P2002.
// Solution: retry the get-next + insert up to N times.
// Usage:  const row = await createWithRefId("CRS", project.id, (refId) =>
//          db.crsItem.create({ data: { projectId, refId, statement, ... } }));
const P2002 = "P2002";
const P_UNIQUE_RETRIES = 5;
export async function createWithRefId<T extends { refId: string }>(
  prefix: "CRS" | "SRS" | "SWRS" | "TC" | "OI",
  projectId: string,
  build: (refId: string) => Promise<T>
): Promise<T> {
  for (let attempt = 0; attempt < P_UNIQUE_RETRIES; attempt++) {
    const refId = await nextRefId(projectId, prefix);
    try {
      return await build(refId);
    } catch (e) {
      const code = (e as { code?: string }).code;
      if (code === P2002 && attempt < P_UNIQUE_RETRIES - 1) continue;
      throw e;
    }
  }
  throw new Error(`createWithRefId: ${prefix} insert failed after ${P_UNIQUE_RETRIES} attempts`);
}
