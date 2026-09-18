// app/components/RequirementTable.tsx
// ASPICE 4 层需求表的通用组件：CRS / SRS / SWRS / TestCase。
// 通过 column 配置 + row mapper 适配 4 种数据形态，避免复制 4 份表。
//
// Edit semantics:
//   - inline edit (文本字段双击) 用 fetcher.submit 把 _action/id/field/value
//     发到本组件的 updateActionUrl（通常是当前 tab 的 URL，例如 /projects/$id/srs）。
//     Remix 自动路由到该 tab 的 index action。
//   - Accept / Reject 等 status change 同上。
//
// Props:
//   rows         : 已映射的通用行数组
//   columns      : 列定义
//   canEdit      : 是否允许编辑
//   updateAction : 该 tab 的 _action 名字（例："updateCrs" / "updateSrs" / "updateSwrs" / "updateTest"）
//   updateActionUrl : 该 tab 的 URL（用于 fetcher.submit 的 action 指向）

import { Fragment, useState } from "react";
import { useFetcher } from "@remix-run/react";
import clsx from "clsx";
import toast from "react-hot-toast";

export type Row = {
  id: string;
  refId: string;
  statement: string;
  status: string;
  [key: string]: unknown;
};

export type Column = {
  key: string;
  label: string;
  width?: string;
  hideOnMobile?: boolean;
  // Future: render?: (value, row) => ReactNode
};

const STATUS_PRESETS: Record<string, { bg: string; text: string; label: string }> = {
  Draft: { bg: "bg-warm-50", text: "text-warm-700", label: "Draft" },
  "Needs Clarification": { bg: "bg-warm-50", text: "text-warm-700", label: "Needs Clarification" },
  Accepted: { bg: "bg-olive/10", text: "text-olive", label: "Accepted" },
  Rejected: { bg: "bg-clay-light", text: "text-clay-dark", label: "Rejected" },
  Implemented: { bg: "bg-olive/15", text: "text-olive", label: "Implemented" },
  Verified: { bg: "bg-olive/20", text: "text-olive", label: "Verified" },
  Open: { bg: "bg-clay-light", text: "text-clay-dark", label: "Open" },
  Resolved: { bg: "bg-olive/15", text: "text-olive", label: "Resolved" },
  Deprecated: { bg: "bg-warm-50", text: "text-warm-500", label: "Deprecated" },
};

type Props = {
  rows: Row[];
  columns: Column[];
  canEdit: boolean;
  updateAction: string;
  updateActionUrl: string;
  emptyMessage?: string;
};

export function RequirementTable({
  rows,
  columns,
  canEdit,
  updateAction,
  updateActionUrl,
  emptyMessage,
}: Props) {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [editingField, setEditingField] = useState<{ id: string; key: string } | null>(null);
  const [editValue, setEditValue] = useState("");
  const [saving, setSaving] = useState(false);
  const fetcher = useFetcher<{ ok: boolean; error?: string }>();

  const startEdit = (id: string, key: string, currentValue: string) => {
    if (!canEdit) return;
    setEditingField({ id, key });
    setEditValue(currentValue);
  };

  const cancelEdit = () => {
    setEditingField(null);
    setEditValue("");
  };

  const saveEdit = async (id: string, key: string) => {
    setSaving(true);
    try {
      fetcher.submit(
        {
          _action: updateAction,
          id,
          field: key,
          value: editValue,
        },
        { method: "post", action: `${updateActionUrl}${updateActionUrl.includes("?") ? "&" : "?"}index` },
      );
      toast.success("已保存");
      setEditingField(null);
      setEditValue("");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "更新失败");
    } finally {
      setSaving(false);
    }
  };

  const setStatus = async (id: string, status: string) => {
    setSaving(true);
    try {
      fetcher.submit(
        {
          _action: updateAction,
          id,
          field: "status",
          value: status,
        },
        { method: "post", action: `${updateActionUrl}${updateActionUrl.includes("?") ? "&" : "?"}index` },
      );
      toast.success(`状态：${status}`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "更新失败");
    } finally {
      setSaving(false);
    }
  };

  if (rows.length === 0) {
    return (
      <div className="border border-dashed border-warm-300 rounded-lg bg-warm-50/30 px-6 py-12 text-center">
        <div className="font-mono text-xs uppercase tracking-widest text-warm-500 mb-2">
          Empty
        </div>
        <div className="font-serif text-base text-warm-700">
          {emptyMessage ?? "尚无数据"}
        </div>
      </div>
    );
  }

  return (
    <div className="border border-warm-300 rounded-lg overflow-hidden bg-paper">
      <table className="w-full text-sm font-sans">
        <thead className="bg-warm-50 border-b border-warm-200">
          <tr>
            <th className="w-8"></th>
            <th className="px-3 py-2 text-left font-mono text-[10px] uppercase tracking-widest text-warm-500">
              Ref ID
            </th>
            <th className="px-3 py-2 text-left font-mono text-[10px] uppercase tracking-widest text-warm-500">
              Statement
            </th>
            {columns.map((col) => (
              <th
                key={col.key}
                className={clsx(
                  "px-3 py-2 text-left font-mono text-[10px] uppercase tracking-widest text-warm-500",
                  col.width,
                  col.hideOnMobile && "hidden md:table-cell",
                )}
              >
                {col.label}
              </th>
            ))}
            <th className="px-3 py-2 text-left font-mono text-[10px] uppercase tracking-widest text-warm-500 w-32">
              Status
            </th>
            <th className="px-3 py-2 text-left font-mono text-[10px] uppercase tracking-widest text-warm-500 w-36">
              Actions
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const isExpanded = expandedId === row.id;
            return (
              <Fragment key={row.id}>
                <tr
                  className={clsx(
                    "border-b border-warm-100 last:border-b-0 hover:bg-warm-50/30 transition-colors",
                    isExpanded && "bg-warm-50/30",
                  )}
                >
                  <td className="px-2 py-2 text-center">
                    <button
                      type="button"
                      onClick={() => setExpandedId(isExpanded ? null : row.id)}
                      className="text-warm-500 hover:text-slate transition-colors text-xs"
                      aria-label={isExpanded ? "折叠" : "展开"}
                    >
                      {isExpanded ? "▼" : "▶"}
                    </button>
                  </td>
                  <td className="px-3 py-2 font-mono text-xs text-slate font-medium whitespace-nowrap">
                    {row.refId}
                  </td>
                  <td className="px-3 py-2 text-sm text-slate leading-relaxed">
                    {editingField?.id === row.id && editingField.key === "statement" ? (
                      <InlineEdit
                        value={editValue}
                        onChange={setEditValue}
                        onSave={() => saveEdit(row.id, "statement")}
                        onCancel={cancelEdit}
                        saving={saving}
                      />
                    ) : (
                      <span
                        className={clsx(
                          "cursor-pointer",
                          canEdit && "hover:bg-warm-100 px-1 -mx-1 rounded",
                        )}
                        onDoubleClick={() => startEdit(row.id, "statement", String(row.statement ?? ""))}
                        title={canEdit ? "双击编辑" : undefined}
                      >
                        {row.statement}
                      </span>
                    )}
                  </td>
                  {columns.map((col) => {
                    const cellVal = String(row[col.key] ?? "");
                    const isEditingThis =
                      editingField?.id === row.id && editingField.key === col.key;
                    return (
                      <td
                        key={col.key}
                        className={clsx(
                          "px-3 py-2 text-xs font-mono whitespace-nowrap",
                          col.hideOnMobile && "hidden md:table-cell",
                        )}
                      >
                        {isEditingThis ? (
                          <InlineEdit
                            value={editValue}
                            onChange={setEditValue}
                            onSave={() => saveEdit(row.id, col.key)}
                            onCancel={cancelEdit}
                            saving={saving}
                          />
                        ) : (
                          <span
                            className={clsx(
                              "cursor-pointer",
                              canEdit && "hover:bg-warm-100 px-1 -mx-1 rounded",
                            )}
                            onDoubleClick={() => startEdit(row.id, col.key, cellVal)}
                            title={canEdit ? "双击编辑" : undefined}
                          >
                            {cellVal || <span className="text-warm-300">·</span>}
                          </span>
                        )}
                      </td>
                    );
                  })}
                  <td className="px-3 py-2">
                    <StatusPill status={String(row.status ?? "")} />
                  </td>
                  <td className="px-3 py-2">
                    {canEdit ? (
                      <div className="flex flex-wrap gap-1">
                        <button
                          type="button"
                          onClick={() => setStatus(row.id, "Accepted")}
                          disabled={saving}
                          className="text-[10px] font-mono uppercase tracking-wider px-2 py-0.5 rounded border border-olive/40 bg-olive/5 text-olive hover:bg-olive/10 disabled:opacity-50"
                        >
                          ✓ Accept
                        </button>
                        <button
                          type="button"
                          onClick={() => setStatus(row.id, "Rejected")}
                          disabled={saving}
                          className="text-[10px] font-mono uppercase tracking-wider px-2 py-0.5 rounded border border-clay bg-clay-light text-clay-dark hover:bg-clay/20 disabled:opacity-50"
                        >
                          ✕ Reject
                        </button>
                      </div>
                    ) : (
                      <span className="text-[10px] font-mono uppercase text-warm-300">read-only</span>
                    )}
                  </td>
                </tr>
                {isExpanded && (
                  <tr className="bg-warm-50/50 border-b border-warm-100 last:border-b-0">
                    <td colSpan={4 + columns.length + 2} className="px-6 py-4">
                      <div className="space-y-2 text-xs font-sans">
                        <DetailRow label="Ref ID" value={row.refId} mono />
                        <DetailRow label="ID" value={row.id} mono />
                        {Object.entries(row)
                          .filter(([k]) => !["id", "refId", "statement", "status"].includes(k))
                          .map(([k, v]) => (
                            <DetailRow key={k} label={k} value={String(v ?? "")} />
                          ))}
                      </div>
                    </td>
                  </tr>
                )}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function InlineEdit({
  value,
  onChange,
  onSave,
  onCancel,
  saving,
}: {
  value: string;
  onChange: (v: string) => void;
  onSave: () => void;
  onCancel: () => void;
  saving: boolean;
}) {
  return (
    <div className="flex items-center gap-1">
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") onSave();
          if (e.key === "Escape") onCancel();
        }}
        autoFocus
        className="flex-1 min-w-0 border border-warm-400 rounded px-2 py-0.5 text-xs bg-paper focus:outline-none focus:ring-1 focus:ring-slate"
      />
      <button
        type="button"
        onClick={onSave}
        disabled={saving}
        className="text-[10px] font-mono uppercase px-2 py-0.5 rounded border border-olive/40 bg-olive/5 text-olive hover:bg-olive/10 disabled:opacity-50"
      >
        {saving ? "..." : "Save"}
      </button>
      <button
        type="button"
        onClick={onCancel}
        disabled={saving}
        className="text-[10px] font-mono uppercase px-2 py-0.5 rounded border border-warm-300 bg-paper text-warm-700 hover:border-warm-500 disabled:opacity-50"
      >
        Esc
      </button>
    </div>
  );
}

function StatusPill({ status }: { status: string }) {
  const preset = STATUS_PRESETS[status] ?? {
    bg: "bg-warm-50",
    text: "text-warm-700",
    label: status,
  };
  return (
    <span
      className={clsx(
        "inline-block text-[10px] font-mono uppercase tracking-wider px-2 py-0.5 rounded-full border border-warm-300",
        preset.bg,
        preset.text,
      )}
    >
      {preset.label}
    </span>
  );
}

function DetailRow({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex gap-3">
      <span className="font-mono text-[10px] uppercase tracking-widest text-warm-500 w-32 shrink-0">
        {label}
      </span>
      <span className={clsx("text-xs text-slate flex-1", mono && "font-mono")}>
        {value || <span className="text-warm-300">·</span>}
      </span>
    </div>
  );
}
