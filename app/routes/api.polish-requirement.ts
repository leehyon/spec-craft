// app/routes/api.polish-requirement.ts
// Resource route: POST /api/polish-requirement
// 入参: application/json, { text: string }
// 出参: { ok: true, polished, originalLength, polishedLength }
//       | { ok: false, error, status }
import type { ActionFunction, LoaderFunction } from "@remix-run/node";
import { json } from "@remix-run/node";
import { requireUserId } from "~/utils/auth.server";
import { claimSlot, releaseSlot } from "~/utils/idempotency.server";
import { polishRequirementText } from "~/utils/openai.server";

export const loader: LoaderFunction = () => {
  return json({ ok: false, error: "Method Not Allowed" }, { status: 405 });
};

// 限制：单次润色最多 32,000 字符（约 51K token，128K 上下文下安全）
// 防止 LLM thinking + output 撑爆窗口；PDF 提取已截到 50K，这里是二次保险
const MAX_INPUT_LENGTH = 32_000;
const POLISH_TIMEOUT_MS = 60_000;
// 复用 30s 幂等窗口（与项目内生成按钮一致）
const IDEMPOTENCY_TTL_MS = 30_000;

export const action: ActionFunction = async ({ request }) => {
  await requireUserId(request);

  if (request.method !== "POST") {
    return json({ ok: false, error: "仅支持 POST" }, { status: 405 });
  }

  const ct = request.headers.get("content-type") || "";
  if (!ct.includes("application/json")) {
    return json(
      { ok: false, error: "请求必须是 application/json" },
      { status: 400 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json(
      { ok: false, error: "JSON 解析失败" },
      { status: 400 }
    );
  }

  const text = (body as { text?: unknown })?.text;
  if (typeof text !== "string") {
    return json(
      { ok: false, error: "缺少 text 字段或类型错误" },
      { status: 400 }
    );
  }

  const trimmed = text.trim();
  if (trimmed.length === 0) {
    return json(
      { ok: false, error: "文本为空，无需润色" },
      { status: 400 }
    );
  }

  if (trimmed.length > MAX_INPUT_LENGTH) {
    return json(
      {
        ok: false,
        error: `文本超过 ${MAX_INPUT_LENGTH.toLocaleString()} 字符上限。请先在编辑框里手动删减到 ${MAX_INPUT_LENGTH.toLocaleString()} 字符以内再润色`,
      },
      { status: 413 }
    );
  }

  // 服务端幂等：同用户 30s 内只允许一次润色（避免用户连点浪费 token）
  const userId = await requireUserId(request);
  const slotKey = `user:${userId}:polish-requirement`;
  if (!claimSlot(slotKey, IDEMPOTENCY_TTL_MS)) {
    return json(
      { ok: false, error: "操作过于频繁，请稍候 30 秒后再试。" },
      { status: 429 }
    );
  }

  try {
    const polished = await Promise.race([
      polishRequirementText(trimmed),
      new Promise<string>((_, reject) =>
        setTimeout(
          () => reject(new Error("polish timeout")),
          POLISH_TIMEOUT_MS
        )
      ),
    ]);

    // 双保险：即使 callProvider 没抛错（漏网），也要在 route 层再校验一次空返回。
    // 防止"模型静默返回 polished:'' + 前端 typeof === 'string' 校验通过"覆盖 textarea 为空。
    if (polished.trim().length === 0) {
      releaseSlot(slotKey);
      return json(
        {
          ok: false,
          error: "AI 润色返回为空（模型没有产出可见文本）。可以尝试切换 model 或缩短输入后重试。",
        },
        { status: 502 }
      );
    }

    return json({
      ok: true,
      polished,
      originalLength: trimmed.length,
      polishedLength: polished.length,
    });
  } catch (error) {
    // 失败立即释放槽位，允许立刻重试
    releaseSlot(slotKey);
    console.error("polishRequirementText crashed:", error);
    // 不透传上游原始错误信息，只映射为通用中文文案
    const friendly = sanitizePolishError(error);
    // 业务错误（如 thinking-only）保留原诊断信息，因为这是用户能采取行动的关键信号；
    // 网络/auth 错误则收敛为通用文案，避免暴露上游细节。
    return json({ ok: false, error: friendly }, { status: 502 });
  }
};

/**
 * 把上游错误收敛为中文文案。
 * 规则：
 *   - HTTP 401/403/404/429/5xx → 收敛为通用提示（避免暴露上游 detail）
 *   - 业务错误（thinking 占满 / 空内容 / 结构异常）→ 透传 Error.message 原文
 *     因为这些提示里带"切换 model / 缩短输入"等具体建议，对用户有用
 */
function sanitizePolishError(error: unknown): string {
  if (!error || typeof error !== "object") {
    return "AI 整理失败：未知错误。已保留原文，请继续操作。";
  }
  // 业务错误优先：openai.server.ts 抛出的 Error 没有 .status
  const e = error as {
    status?: unknown;
    statusCode?: unknown;
    message?: unknown;
  };
  const status =
    typeof e.status === "number"
      ? e.status
      : typeof e.statusCode === "number"
        ? e.statusCode
        : null;

  // 无 status 字段 = 业务错误（来自 openai.server.ts 主动 throw）
  if (status === null) {
    const msg = typeof e.message === "string" ? e.message : "";
    if (msg) return `AI 整理失败：${msg}。已保留原文，请继续操作。`;
    return "AI 整理失败：未知业务错误。已保留原文，请继续操作。";
  }

  // HTTP 错误按状态码收敛
  switch (status) {
    case 401:
      return "AI 整理失败：API Key 无效或已过期。已保留原文，请继续操作。";
    case 403:
      return "AI 整理失败：当前 API Key 无权访问该模型。已保留原文，请继续操作。";
    case 404:
      return "AI 整理失败：找不到该模型或端点地址错误。已保留原文，请继续操作。";
    case 408:
    case 504:
      return "AI 整理超时，请稍后重试或换更小的输入。已保留原文，请继续操作。";
    case 429:
      return "AI 整理请求被限流，请稍候再试。已保留原文，请继续操作。";
    default:
      return "AI 整理失败：服务暂时不可用。已保留原文，请继续操作。";
  }
}