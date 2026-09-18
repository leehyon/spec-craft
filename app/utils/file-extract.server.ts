// app/utils/file-extract.server.ts
// 服务端文件提取：仅接 PDF / TXT / MD，
// 校验 MIME + magic-bytes（不能只看扩展名）+ 限大小 + 限超时 + 截断超长文本。
// PDF 提取用 unpdf（pdfjs-dist 的 Node 友好封装，纯 ESM），
// 不再使用 pdf-parse（其内置 webpack 打包的 PDF.js 在 Vite SSR 下 buffer 处理有 bug）。

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB
export const EXTRACT_TIMEOUT_MS = 30_000;
export const MAX_TEXT_LENGTH = 50_000;

const ALLOWED_MIME = new Set([
  "application/pdf",
  "text/plain",
  "text/markdown",
  // 浏览器对 .md 常给 octet-stream，宽松放行
  "application/octet-stream",
  "application/x-pdf",
]);

export type ExtractedFile = {
  text: string;
  charCount: number;
  truncated: boolean;
  fileName: string;
  fileType: "pdf" | "text";
};

export class FileExtractError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

// magic bytes 校验：头 4 字节
function sniff(buf: Buffer, mime: string): "pdf" | "text" | null {
  if (buf.length >= 4 && buf.slice(0, 4).toString("ascii") === "%PDF") {
    return "pdf";
  }
  // 文本：尝试 utf-8 解码前 512 字节，若不含 NUL byte 且都是合法 utf-8 即可信
  const head = buf.slice(0, Math.min(512, buf.length));
  if (head.includes(0)) return null;
  try {
    const decoded = head.toString("utf-8");
    // 必须能打印或常见空白字符
    if (/[\x09\x0a\x0d\x20-\x7e\u00a0-\u9fff]/.test(decoded)) {
      return "text";
    }
  } catch {
    /* fallthrough */
  }
  return null;
}

function withTimeout<T>(p: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new FileExtractError(`${label} 超时 (${ms}ms)`, 504)), ms);
    p.then(
      (v) => {
        clearTimeout(t);
        resolve(v);
      },
      (e) => {
        clearTimeout(t);
        reject(e);
      }
    );
  });
}

export async function extractRequirementFile(
  file: File,
  options: {
    maxBytes?: number;
    timeoutMs?: number;
    maxTextLength?: number;
  } = {}
): Promise<ExtractedFile> {
  const maxBytes = options.maxBytes ?? MAX_UPLOAD_BYTES;
  const timeoutMs = options.timeoutMs ?? EXTRACT_TIMEOUT_MS;
  const maxTextLength = options.maxTextLength ?? MAX_TEXT_LENGTH;

  if (!file || file.size === 0) {
    throw new FileExtractError("文件为空，请重新选择。", 400);
  }
  if (file.size > maxBytes) {
    throw new FileExtractError(
      `文件超过 ${(maxBytes / 1024 / 1024).toFixed(0)} MB 限制 (当前 ${(file.size / 1024 / 1024).toFixed(2)} MB)`,
      413
    );
  }
  if (file.type && !ALLOWED_MIME.has(file.type)) {
    throw new FileExtractError(`不支持的文件类型：${file.type}`, 415);
  }

  const buf = Buffer.from(await file.arrayBuffer());
  const kind = sniff(buf, file.type);
  if (!kind) {
    throw new FileExtractError("文件格式无法识别（既不是合法 PDF，也不是 UTF-8 文本）", 415);
  }

  let rawText = "";
  if (kind === "pdf") {
    // Buffer → Uint8Array（unpdf/pdfjs-dist 要求 Uint8Array 不是 Buffer）
    const u8 = new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
    const { extractText } = await import("unpdf");
    const result = await withTimeout(
      extractText(u8, { mergePages: true }),
      timeoutMs,
      "PDF 解析"
    );
    rawText = (result.text || "").trim();
  } else {
    rawText = buf.toString("utf-8").trim();
  }

  if (!rawText) {
    throw new FileExtractError(
      "未能从文件中提取到任何文本。扫描版 PDF / 图片 PDF 暂不支持 OCR，请改用手动粘贴文本。",
      422
    );
  }

  const truncated = rawText.length > maxTextLength;
  const text = truncated ? rawText.slice(0, maxTextLength) : rawText;

  return {
    text,
    charCount: text.length,
    truncated,
    fileName: file.name || "未命名文件",
    fileType: kind,
  };
}