// app/utils/openai.server.ts
// 单一 OpenAI Chat Completions 协议。
// 国内主流大模型服务（DeepSeek / 智谱 GLM / MiniMax / 月之暗面 Kimi / 通义千问等）都
// 暴露了 OpenAI 兼容的 /v1/chat/completions 端点，因此只需 baseURL 切换就能互通。

import OpenAI from "openai";

// ---------- 客户端构造 ----------

const apiKey = process.env.OPENAI_API_KEY;
const baseURL = process.env.OPENAI_BASE_URL;

if (!apiKey) {
  throw new Error(
    "OPENAI_API_KEY 环境变量未设置。请在 .env 中填写（key 可来自任意 OpenAI 兼容服务），然后重启服务。"
  );
}

// 不带 /v1 后缀时自动补，避免国内某些 baseURL 写法的歧义
function normalizeBaseURL(url: string): string {
  return /\/v\d+$/.test(url) ? url : url.replace(/\/+$/, "") + "/v1";
}

let _client: OpenAI | null = null;
function getClient(): OpenAI {
  if (!_client) {
    _client = new OpenAI({
      apiKey,
      ...(baseURL ? { baseURL: normalizeBaseURL(baseURL) } : {}),
      maxRetries: 1,
      timeout: 60_000,
    });
  }
  return _client;
}

function requireModel(): string {
  const m = process.env.AI_MODEL;
  if (!m) {
    throw new Error(
      "AI_MODEL 环境变量未设置。请在 .env 中根据服务商填写对应模型名（如 deepseek-chat / glm-4.6 / gpt-4o）。"
    );
  }
  return m;
}

// ---------- 错误收敛 ----------

function statusFromError(error: unknown): number | null {
  if (!error || typeof error !== "object") return null;
  const e = error as { status?: unknown; statusCode?: unknown; error?: { status?: unknown } };
  if (typeof e.status === "number") return e.status;
  if (typeof e.statusCode === "number") return e.statusCode;
  if (e.error && typeof e.error.status === "number") return e.error.status;
  return null;
}

export function sanitizeAiError(error: unknown): string {
  const status = statusFromError(error);
  if (status !== null) {
    switch (status) {
      case 401:
        return "AI 服务认证失败：API Key 无效或已过期。";
      case 403:
        return "AI 服务拒绝访问：当前 API Key 无权访问该模型。";
      case 404:
        return "AI 服务找不到该模型或端点地址错误。";
      case 429:
        return "AI 服务限流：请求过于频繁，请稍后重试。";
      case 408:
      case 504:
        return "AI 服务超时，请稍后重试或换更小的输入。";
      case 500:
      case 502:
      case 503:
        return "AI 服务暂不可用，请稍后重试。";
      default:
        return `AI 服务调用失败 (HTTP ${status})。`;
    }
  }
  if (error instanceof Error) {
    return `AI 服务调用失败：${error.message}`;
  }
  return "AI 服务调用失败：未知错误。";
}

// ---------- 统一调用 ----------

export interface CompleteRequest {
  system: string;
  userText: string;
  maxTokens?: number;
}

/**
 * 单轮 chat.completions 调用。统一处理:
 *   - empty content (含"模型把预算花在 reasoning_content 上"诊断)
 *   - non-string content (结构异常)
 *   - 任何上游错误抛到这里 → caller 用 sanitizeAiError 收敛
 */
export async function complete(req: CompleteRequest): Promise<string> {
  const model = requireModel();
  const client = getClient();

    // 构造请求参数。
  //   - reasoning_effort: "low" 让 model 减少思考（OpenAI 标准；DeepSeek / Kimi 等
  //     vendor 不识别会透传忽略，不影响其它 vendor）
  //   - max_tokens 在 llm.server.ts 里调到 32K，防止 reasoning 模式吃掉全部 budget
  //   - system prompt 末尾追加"不要思考直接给 JSON"的强制指令
  const createParams: Record<string, unknown> = {
    model,
    temperature: 0.7,
    messages: [
      {
        role: "system",
        content:
          req.system +
          "\n\n[强制输出格式] 禁止 reasoning / thinking / chain-of-thought。\n" +
          "立即、直接给出最终 JSON 输出。不要任何思考过程、不要 step-by-step 分析、\n" +
          "不要 '让我先...', '我需要...', '好的，我现在开始...' 等自然语言前言。\n" +
          "第一字符必须是 [ 或 {。",
      },
      { role: "user", content: req.userText },
    ],
  };
  if (req.maxTokens) {
    createParams.max_tokens = req.maxTokens;
  }
  // 通过 env 控制是否启用 low effort（默认开启）
  const reasoningEffort = process.env.AI_REASONING_EFFORT || "low";
  if (reasoningEffort !== "off") {
    createParams.reasoning_effort = reasoningEffort;
  }
  // 高级：vendor-specific 参数注入
  if (process.env.AI_EXTRA_BODY) {
    try {
      Object.assign(createParams, JSON.parse(process.env.AI_EXTRA_BODY));
    } catch (e) {
      console.warn("[openai.server] AI_EXTRA_BODY parse failed:", e);
    }
  }
  const resp = await client.chat.completions.create(
    createParams as unknown as Parameters<typeof client.chat.completions.create>[0],
  );

  const msg = resp.choices[0]?.message;
  const content = msg?.content;

  if (typeof content !== "string") {
    throw new Error("模型返回了非文本内容（结构异常）");
  }
  if (content.trim().length === 0) {
    // DeepSeek V4 / Kimi K3 / GLM-5 默认开启 reasoning，可能把 max_tokens 全花在
    // reasoning_content 上，content 是空串。区分两种情况给不同诊断。
    const reasoning = (msg as { reasoning_content?: string } | undefined)
      ?.reasoning_content;
    if (typeof reasoning === "string" && reasoning.length > 0) {
      throw new Error(
        "模型把输出预算全部花在 reasoning 上，没有产出可见文本。可以尝试切换 model 或缩短输入。"
      );
    }
    throw new Error("模型返回了空内容");
  }
  return content;
}

// ---------- 业务函数（保留原签名 + 原 prompt） ----------

const SYSTEM_USER_STORIES = `你是一位专业的需求分析师和敏捷开发专家。你的任务是分析用户的需求文档，并生成高质量的用户故事。
          用户故事应该遵循以下格式：作为一个[角色]，我想要[功能]，以便[好处]。
          请确保生成的用户故事全面覆盖所提供需求文档中的所有功能点，并适当分类组织。`;

const SYSTEM_ENTITIES = `你是一位专业的需求分析师和数据建模专家。你的任务是分析用户的需求文档，并识别出关键的业务实体。
          对于每个实体，请详细列出其属性、数据类型、约束条件、与其他实体的关系等。
          请以结构化的JSON格式返回，以便前端可以轻松解析和显示。`;

const SYSTEM_DB_DESIGN = `你是一位专业的数据库设计师和架构师。你的任务是分析用户的需求文档，并生成详细的数据库设计。
          请包括表结构、字段定义、主键/外键关系、索引建议等内容。
          生成的设计应当既符合规范化原则，又考虑到性能优化。
          请以结构化的格式返回，并提供可以导入到PowerDesigner或类似工具的SQL脚本。`;

export async function generateUserStories(requirementText: string) {
  try {
    const text = await complete({
      system: SYSTEM_USER_STORIES,
      userText: `基于以下需求文档，生成一组全面的用户故事：\n\n${requirementText}`,
    });
    return text || "无法生成用户故事";
  } catch (error) {
    console.error("调用 AI provider 时出错:", error);
    return sanitizeAiError(error);
  }
}

export async function generateEntities(requirementText: string) {
  try {
    const text = await complete({
      system: SYSTEM_ENTITIES,
      userText: `基于以下需求文档，识别并详细描述所有关键业务实体：\n\n${requirementText}`,
    });
    return text || "无法识别业务实体";
  } catch (error) {
    console.error("调用 AI provider 时出错:", error);
    return sanitizeAiError(error);
  }
}

export async function generateDatabaseDesign(requirementText: string) {
  try {
    const text = await complete({
      system: SYSTEM_DB_DESIGN,
      userText: `基于以下需求文档，设计一个优化的数据库结构：\n\n${requirementText}`,
    });
    return text || "无法生成数据库设计";
  } catch (error) {
    console.error("调用 AI provider 时出错:", error);
    return sanitizeAiError(error);
  }
}

// ---------- 文本润色（PDF 提取后的可选整理步骤） ----------

const SYSTEM_POLISH = `你是一名软件需求编辑。请对以下从 PDF 或扫描文件提取的原始需求文本做整理润色，严格遵守规则：

1. 删除页眉页脚、页码、表格残留、章节标记（如"第 X 章"）、广告/水印等非需求内容
2. 修复明显的格式错误（如被错误断行的句子、OCR 连字错误），但不要改变原意
3. 保留原文的结构（功能列表、章节标题、编号、列表项），不要重新组织
4. 不要发明原文中没有的功能或需求 —— 润色不是创作
5. 如果原文已经是清晰的，直接原样返回，不要做任何多余改动
6. 只输出整理后的纯文本正文，不要任何前缀说明、不要 markdown 代码块包裹、不要 JSON

原文如下`;

export async function polishRequirementText(rawText: string): Promise<string> {
  const text = await complete({
    system: SYSTEM_POLISH,
    userText: rawText,
    // max_tokens 留大些，给思考留余地。
    // 默认模型如果开了 reasoning，4K 可能不够（思考 3K + 正文 1K），导致只返思考。
    // 16K 足够覆盖绝大多数 polish 任务的"思考+正文"合计。
    maxTokens: 16_384,
  });
  return text.trim();
}

// 调试用：暴露当前 provider 描述（来自 baseURL）
export function getActiveProvider(): string {
  return baseURL ? baseURL : "openai (官方)";
}
