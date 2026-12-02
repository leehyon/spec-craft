/**
 * ASPICE schema validators.
 *
 * 设计原则:
 *   1. Schema 默认值只用于系统字段（id / createdAt），不允许伪造工程语义字段。
 *   2. 漏填 = 校验失败；不允许通过 .default() 兜底 priority / category / statement。
 *   3. statement 长度: 1-4000 (硬上限)。<10 视为无效。>2000 触发 soft warning (仅记 AiRun)。
 *   4. category 枚举来自 CrsItem.domain 历史定义，10 选 1。
 *   5. priority 4 选 1：must / should / may / UNSPECIFIED (漏填 → UNSPECIFIED via prompt 指令)。
 *   6. zod 校验失败时抛 `ValidationError`，错误信息附原始 item 帮助诊断。
 *
 * 与 llm.server.ts 的协作:
 *   - parseJsonArray() 处理语法层（markdown fence / 前言 / items 包裹）
 *   - 本文件 schema 处理字段 / 枚举 / 长度
 */

import { z } from "zod";

// ----------------------------------------------------------------------------
// 共用枚举
// ----------------------------------------------------------------------------
export const CATEGORY_ENUM = [
  "Functional",
  "Diagnostic",
  "Communication",
  "Interface",
  "Safety",
  "Security",
  "Calibration",
  "Timing",
  "Data",
  "Resource",
] as const;

export const PRIORITY_ENUM = [
  "must",
  "should",
  "may",
  "UNSPECIFIED",
] as const;

export const STATUS_ENUM_CRS = [
  "Draft",
  "Accepted",
  "Needs Clarification",
  "Rejected",
] as const;

export const STATUS_ENUM_DERIVED = [
  "Draft",
  "Accepted",
  "Needs Clarification",
  "Rejected",
] as const;

export const DERIVED_ENUM = ["No", "Yes", "Partial"] as const;

export const VERIFICATION_METHOD_ENUM = [
  "Review",
  "Analysis",
  "Inspection",
  "Test",
  "Demonstration",
  "Unknown",
] as const;

export const TEST_TYPE_ENUM = [
  "Unit",
  "Integration",
  "Qualification",
] as const;

export const SOFTWARE_BOUNDARY_ENUM = [
  "Application",
  "Diagnostic",
  "Platform",
  "Communication Stack",
  "Safety",
  "Cyber",
  "Calibration",
  "SW-HW Interface",
  "Unknown",
] as const;

// ----------------------------------------------------------------------------
// 共用字段定义
// ----------------------------------------------------------------------------

/**
 * statement 字段：必填、长度 1-4000。
 * 长度检查返回两种信号：
 *   - 硬错误：length < 10 或 > 4000 -> 拒绝
 *   - 软警告：2000 < length <= 4000 -> 接受但记录到 softWarnings
 */
const STATEMENT_MIN = 10;
const STATEMENT_SOFT_WARN = 2000;
const STATEMENT_HARD_MAX = 4000;

const StatementSchema = z
  .string({ required_error: "statement 必填", invalid_type_error: "statement 必须是字符串" })
  .min(STATEMENT_MIN, `statement 至少 ${STATEMENT_MIN} 字符（视为无效需求）`)
  .max(STATEMENT_HARD_MAX, `statement 长度上限 ${STATEMENT_HARD_MAX} 字符 (实际 ${STATEMENT_HARD_MAX}+)`);

/**
 * 检查 statement soft warning（> 2000 字符）。
 * 不抛错，返回 { softWarnings, cleaned } 让 caller 决定记录。
 */
export function checkSoftWarnings(items: unknown[]): string[] {
  const warnings: string[] = [];
  for (let i = 0; i < items.length; i++) {
    const item = items[i] as { statement?: unknown } | undefined;
    const s = item?.statement;
    if (typeof s === "string" && s.length > STATEMENT_SOFT_WARN && s.length <= STATEMENT_HARD_MAX) {
      warnings.push(
        `item[${i}].statement 长度 ${s.length} 超过软警告阈值 ${STATEMENT_SOFT_WARN}，建议拆分`
      );
    }
  }
  return warnings;
}

// ----------------------------------------------------------------------------
// CRS schema
// ----------------------------------------------------------------------------
export const CrsItemLlmSchema = z.object({
  statement: StatementSchema,
  category: z.enum(CATEGORY_ENUM, {
    errorMap: () => ({
      message: `category 必须是 ${CATEGORY_ENUM.length} 个枚举之一: ${CATEGORY_ENUM.join("/")}`,
    }),
  }),
  priority: z.enum(PRIORITY_ENUM, {
    errorMap: () => ({
      message: `priority 必须是 ${PRIORITY_ENUM.length} 个枚举之一: ${PRIORITY_ENUM.join("/")} (不确定 → UNSPECIFIED)`,
    }),
  }),
  sourceRef: z.string().max(500).optional(),
  rationale: z.string().max(2000).optional(),
});

export const CrsItemsLlmSchema = z.array(CrsItemLlmSchema).min(1).max(50);

// ----------------------------------------------------------------------------
// SRS schema
// ----------------------------------------------------------------------------
export const SrsItemLlmSchema = z.object({
  statement: StatementSchema,
  category: z.enum(CATEGORY_ENUM),
  priority: z.enum(PRIORITY_ENUM),
  parentCrsRef: z
    .string()
    .regex(/^CRS-\d{4,}$/, "parentCrsRef 必须匹配 CRS-NNNN (例如 CRS-0001)")
    .optional(),
  derived: z.enum(DERIVED_ENUM).optional(),
  rationale: z.string().max(2000).optional(),
  verificationMethod: z.enum(VERIFICATION_METHOD_ENUM).optional(),
});

export const SrsItemsLlmSchema = z.array(SrsItemLlmSchema).min(1).max(50);

// ----------------------------------------------------------------------------
// SWRS schema
// ----------------------------------------------------------------------------
export const SwrsItemLlmSchema = z.object({
  statement: StatementSchema,
  category: z.enum(CATEGORY_ENUM),
  priority: z.enum(PRIORITY_ENUM),
  parentSrsRef: z
    .string()
    .regex(/^SRS-\d{4,}$/, "parentSrsRef 必须匹配 SRS-NNNN")
    .optional(),
  softwareBoundary: z.enum(SOFTWARE_BOUNDARY_ENUM).optional(),
  derived: z.enum(DERIVED_ENUM).optional(),
  rationale: z.string().max(2000).optional(),
  verificationMethod: z.enum(VERIFICATION_METHOD_ENUM).optional(),
});

export const SwrsItemsLlmSchema = z.array(SwrsItemLlmSchema).min(1).max(50);

// ----------------------------------------------------------------------------
// TestCase schema
// ----------------------------------------------------------------------------
const TestStepSchema = z.object({
  step: z.string().min(1).max(500),
  expected: z.string().max(500).optional(),
});

export const TestCaseLlmSchema = z.object({
  title: z.string().min(3).max(200),
  statement: StatementSchema.optional(),
  priority: z.enum(PRIORITY_ENUM).optional(),
  parentSwrsRef: z
    .string()
    .regex(/^SWRS-\d{4,}$/, "parentSwrsRef 必须匹配 SWRS-NNNN")
    .optional(),
  testType: z.enum(TEST_TYPE_ENUM).optional(),
  precondition: z.string().max(2000).optional(),
  steps: z.array(TestStepSchema).min(1).max(50),
  expectedResult: z.string().min(1).max(2000),
});

export const TestCasesLlmSchema = z.array(TestCaseLlmSchema).min(1).max(50);

// ----------------------------------------------------------------------------
// 统一入口
// ----------------------------------------------------------------------------
export type CrsItemLlm = z.infer<typeof CrsItemLlmSchema>;
export type SrsItemLlm = z.infer<typeof SrsItemLlmSchema>;
export type SwrsItemLlm = z.infer<typeof SwrsItemLlmSchema>;
export type TestCaseLlm = z.infer<typeof TestCaseLlmSchema>;

/**
 * 把 z.ZodError 转成短诊断信息（首条失败即可，附原始 item 帮助定位）。
 */
export function formatZodError(err: z.ZodError, rawItems: unknown[]): string {
  const issue = err.issues[0];
  if (!issue) return err.message;
  const path = issue.path.join(".");
  const idx = issue.path[0];
  const rawSnippet =
    typeof idx === "number" && rawItems[idx]
      ? JSON.stringify(rawItems[idx]).substring(0, 300)
      : "(item missing)";
  return `${path}: ${issue.message} | 原始输入: ${rawSnippet}`;
}