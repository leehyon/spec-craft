// app/routes/api.extract-requirement.ts
// Resource route: POST /api/extract-requirement
// 入参: multipart/form-data, file=<binary>
// 出参: { ok: true, text, charCount, truncated, fileName, fileType }
//       | { ok: false, error: string, status }
import type { ActionFunction, LoaderFunction } from "@remix-run/node";
import { json } from "@remix-run/node";
import { requireUserId } from "~/utils/auth.server";
import {
  extractRequirementFile,
  FileExtractError,
} from "~/utils/file-extract.server";

// 不支持 GET —— 防止有人误访问导致 500
export const loader: LoaderFunction = () => {
  return json({ ok: false, error: "Method Not Allowed" }, { status: 405 });
};

export const action: ActionFunction = async ({ request }) => {
  // 鉴权：必须登录（避免被匿名滥用提取能力）
  await requireUserId(request);

  if (request.method !== "POST") {
    return json({ ok: false, error: "仅支持 POST" }, { status: 405 });
  }

  const ct = request.headers.get("content-type") || "";
  if (!ct.includes("multipart/form-data")) {
    return json(
      { ok: false, error: "请求必须是 multipart/form-data" },
      { status: 400 }
    );
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch (e) {
    return json(
      {
        ok: false,
        error: `无法解析表单: ${e instanceof Error ? e.message : "未知错误"}`,
      },
      { status: 400 }
    );
  }

  const file = form.get("file");
  if (!(file instanceof File)) {
    return json(
      { ok: false, error: "未找到文件字段 'file'" },
      { status: 400 }
    );
  }

  try {
    const result = await extractRequirementFile(file);
    return json({
      ok: true,
      text: result.text,
      charCount: result.charCount,
      truncated: result.truncated,
      fileName: result.fileName,
      fileType: result.fileType,
    });
  } catch (e) {
    if (e instanceof FileExtractError) {
      return json({ ok: false, error: e.message }, { status: e.status });
    }
    console.error("extractRequirementFile crashed:", e);
    return json(
      {
        ok: false,
        error: "提取过程出现异常，请稍后重试或换一份文件。",
      },
      { status: 500 }
    );
  }
};