// app/components/FileDropZone.tsx
// 受控文件选择 + 上传到 /api/extract-requirement + 预览 + 应用
// AI 润色按钮已下放到 textarea 之下，本组件只负责"提取 + 应用到 textarea"
import { useRef, useState } from "react";
import clsx from "clsx";
import toast from "react-hot-toast";

type Status =
  | { kind: "idle" }
  | { kind: "extracting"; fileName: string }
  | {
      kind: "success";
      text: string;
      charCount: number;
      truncated: boolean;
      fileName: string;
      fileType: "pdf" | "text";
    }
  | { kind: "error"; message: string };

interface FileDropZoneProps {
  // 用户点"应用"时回调，文本会被灌进父组件的 textarea
  onApply: (text: string) => void;
  // 父组件当前 textarea 是否有内容——有的话应用按钮文案加"覆盖当前"提醒
  hasExistingText?: boolean;
}

const ACCEPT = ".pdf,.txt,.md,application/pdf,text/plain,text/markdown";
const PREVIEW_LIMIT = 500;

export function FileDropZone({ onApply, hasExistingText = false }: FileDropZoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState<Status>({ kind: "idle" });

  const reset = () => {
    setStatus({ kind: "idle" });
    if (inputRef.current) inputRef.current.value = "";
  };

  const handleFile = async (file: File) => {
    setStatus({ kind: "extracting", fileName: file.name });

    const fd = new FormData();
    fd.append("file", file);

    try {
      const res = await fetch("/api/extract-requirement", {
        method: "POST",
        body: fd,
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        text?: string;
        charCount?: number;
        truncated?: boolean;
        fileName?: string;
        fileType?: "pdf" | "text";
        error?: string;
      };

      if (!res.ok || !data.ok || typeof data.text !== "string") {
        setStatus({
          kind: "error",
          message: data.error || `提取失败 (HTTP ${res.status})`,
        });
        toast.error(data.error || "文件提取失败");
        return;
      }

      const text = data.text;
      setStatus({
        kind: "success",
        text,
        charCount: data.charCount ?? text.length,
        truncated: !!data.truncated,
        fileName: data.fileName || file.name,
        fileType: data.fileType || "text",
      });
      toast.success(`已提取 ${data.charCount ?? text.length} 字符`);
    } catch (e) {
      const msg = e instanceof Error ? e.message : "网络错误";
      setStatus({ kind: "error", message: msg });
      toast.error(msg);
    }
  };

  const onChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) void handleFile(file);
  };

  const handleApply = () => {
    if (status.kind !== "success") return;
    onApply(status.text);
    toast.success(hasExistingText ? "已覆盖当前编辑内容" : "已应用到需求输入框");
    reset();
  };

  const onDiscard = () => {
    reset();
  };

  return (
    <div className="space-y-3">
      {status.kind === "idle" && (
        <label
          htmlFor="requirement-file-upload"
          className="block border border-dashed border-warm-300 rounded-lg bg-warm-50/40 px-6 py-8 text-center cursor-pointer hover:border-slate hover:bg-warm-50 transition-colors"
        >
          <div className="font-mono text-xs text-warm-500 uppercase tracking-widest mb-2">
            File Upload
          </div>
          <div className="font-serif text-base text-slate mb-1">
            点击此处选择文件
          </div>
          <div className="text-xs text-warm-700 font-sans">
            支持 PDF / TXT / Markdown，单文件 ≤ 5 MB
          </div>
          <div className="mt-2 text-[11px] text-warm-500 font-mono">
            ⚠ 扫描版 PDF / 图片 PDF 暂不支持 OCR，请改用手动粘贴
          </div>
          <input
            ref={inputRef}
            id="requirement-file-upload"
            type="file"
            accept={ACCEPT}
            className="sr-only"
            onChange={onChange}
          />
        </label>
      )}

      {status.kind === "extracting" && (
        <div className="rounded-lg border border-warm-300 bg-warm-50 px-6 py-5 flex items-start gap-3">
          <div className="w-2 h-2 rounded-full bg-clay animate-pulse mt-2 flex-shrink-0" />
          <div className="space-y-1">
            <div className="font-mono text-xs text-slate font-medium">
              正在解析 {status.fileName} ...
            </div>
            <div className="text-xs text-warm-700 font-sans">
              依据文件大小，解析耗时约数秒至十几秒。
            </div>
          </div>
        </div>
      )}

      {status.kind === "error" && (
        <div className="rounded-lg border border-clay bg-clay-light px-6 py-4 space-y-2">
          <div className="flex items-start gap-2 font-mono text-xs text-clay-dark">
            <span>✕</span>
            <span>{status.message}</span>
          </div>
          <button
            type="button"
            onClick={reset}
            className="text-xs font-mono text-warm-700 hover:text-slate underline"
          >
            重新选择文件
          </button>
        </div>
      )}

      {status.kind === "success" && (
        <div className="rounded-lg border border-olive bg-warm-50/60 px-6 py-5 space-y-4">
          <div className="flex items-baseline justify-between gap-3">
            <div className="font-mono text-xs text-olive font-semibold">
              ✓ 已提取 {status.charCount.toLocaleString()} 字符
              {status.truncated && (
                <span className="ml-2 text-clay-dark">
                  (内容过长已截断前 50,000 字符)
                </span>
              )}
            </div>
            <span className="font-mono text-[10px] uppercase tracking-wider text-warm-500 px-2 py-0.5 rounded border border-warm-300 bg-paper">
              {status.fileType.toUpperCase()} · {status.fileName}
            </span>
          </div>

          <div className="bg-paper border border-warm-200 rounded p-3 max-h-40 overflow-auto">
            <pre className="whitespace-pre-wrap font-mono text-xs text-slate leading-relaxed">
              {status.text.slice(0, PREVIEW_LIMIT)}
              {status.text.length > PREVIEW_LIMIT && (
                <span className="text-warm-500">
                  {"\n…(共 "}
                  {status.text.length.toLocaleString()}
                  {" 字符，预览仅显示前 "}
                  {PREVIEW_LIMIT}
                  {" 字)"}
                </span>
              )}
            </pre>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-3 pt-2 border-t border-warm-200">
            <button
              type="button"
              onClick={onDiscard}
              className={clsx(
                "px-3 py-1.5 text-xs font-mono uppercase tracking-wider rounded border",
                "border-warm-300 text-warm-700 hover:border-slate hover:text-slate bg-paper transition-colors"
              )}
            >
              放弃
            </button>
            <button
              type="button"
              onClick={handleApply}
              className={clsx(
                "px-4 py-1.5 text-xs font-mono uppercase tracking-wider rounded border",
                "border-slate bg-slate text-paper hover:bg-clay hover:border-clay transition-colors"
              )}
            >
              {hasExistingText ? "覆盖当前 + 应用到输入框 →" : "应用到输入框 →"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}