// app/utils/session.server.ts
import { createCookieSessionStorage, Session } from "@remix-run/node";

// 使用备用密钥确保即使环境变量未设置应用也能启动
const sessionSecret = process.env.SESSION_SECRET || "fallback-dev-secret-do-not-use-in-production";

if (!process.env.SESSION_SECRET) {
  console.warn(
    "⚠️ 警告: SESSION_SECRET 环境变量未设置，正在使用不安全的备用密钥！"
  );
}

// Cookie 的 Secure 属性：只有真正跑在 HTTPS 上才加。
//
// 踩坑记录：曾经写成 secure: NODE_ENV === "production"，结果生产模式跑在
// 纯 HTTP（局域网 http://10.228.36.90:5173）时，浏览器会因为 Secure 标志
// 直接丢弃 session cookie —— 表现为"登录后又跳回登录页"，永远进不去。
//
// 正确做法：看请求本身是不是 HTTPS（代理会带 X-Forwarded-Proto）。
// 这样同一份构建既能跑 HTTP 局域网，也能跑 HTTPS 反代后面。
function isSecureRequest(request: Request): boolean {
  const url = request.url;
  if (url.startsWith("https://")) return true;
  const forwardedProto = request.headers.get("X-Forwarded-Proto");
  if (forwardedProto) return forwardedProto.split(",")[0].trim() === "https";
  return false;
}

// 创建会话存储
export const sessionStorage = createCookieSessionStorage({
  cookie: {
    name: "ai_requirements_session",
    // 默认不强制 Secure；每个响应在 commit 时按请求协议决定（见 commitSession）
    secure: false,
    secrets: [sessionSecret],
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 30, // 30 days
    httpOnly: true,
  },
});

// 创建会话 - 从请求中获取会话
export async function getSession(request: Request) {
  try {
    // 安全地从请求中获取 Cookie
    const cookie = request && request.headers ? request.headers.get("Cookie") : null;
    return sessionStorage.getSession(cookie);
  } catch (error) {
    console.error("获取会话时出错:", error);
    // 返回一个新的空会话而不是抛出错误
    return sessionStorage.getSession();
  }
}

// 提交会话 - 将会话数据保存到 cookie
// 传入 request 时按请求协议决定是否加 Secure 标志。
export async function commitSession(
  session: Session,
  request?: Request
): Promise<string> {
  return sessionStorage.commitSession(session, {
    secure: request ? isSecureRequest(request) : false,
  });
}

// 销毁会话 - 清除 cookie
export async function destroySession(
  session: Session,
  request?: Request
): Promise<string> {
  return sessionStorage.destroySession(session, {
    secure: request ? isSecureRequest(request) : false,
  });
}