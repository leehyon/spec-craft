// app/utils/idempotency.server.ts
// 服务端幂等保护：防止用户连点导致重复调用 OpenAI API 重复扣费。
// 进程内 Map，多实例部署需要换成 Redis (TODO)。
//
// 用法:
//   if (!claimSlot(`project:${id}:userStories`, 30_000)) {
//     return json({ formError: "操作过于频繁，请稍后重试" }, { status: 429 });
//   }
type SlotKey = string;
const slots = new Map<SlotKey, number>();
const DEFAULT_TTL_MS = 30_000;

/**
 * 申请一个时间窗内的执行权。如果同 key 在 ttlMs 内已经领取过，返回 false。
 * 成功领取后请在 finally 里调用 releaseSlot() 提前释放，否则等 ttl 后自动释放。
 */
export function claimSlot(key: SlotKey, ttlMs: number = DEFAULT_TTL_MS): boolean {
  const now = Date.now();
  const existing = slots.get(key);
  if (existing && now - existing < ttlMs) {
    return false;
  }
  slots.set(key, now);
  return true;
}

export function releaseSlot(key: SlotKey): void {
  slots.delete(key);
}