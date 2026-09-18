// app/root.tsx
import { cssBundleHref } from "@remix-run/css-bundle";
import {
  Links,
  LiveReload,
  Meta,
  Outlet,
  Scripts,
  ScrollRestoration,
  useLoaderData,
  json,
  useLocation,
  useSearchParams,
  Link,
} from "@remix-run/react";
import { useEffect } from "react";
import "~/styles/tailwind.css";
import { Toaster } from "react-hot-toast";
import { getUser } from "./utils/auth.server";
import { Navbar } from "~/components/Navbar";
import type { LinksFunction, LoaderFunction } from "@remix-run/node";

export const links: LinksFunction = () => [
  ...(cssBundleHref ? [{ rel: "stylesheet", href: cssBundleHref }] : []),
  {
    rel: "preconnect",
    href: "https://fonts.googleapis.com",
  },
  {
    rel: "preconnect",
    href: "https://fonts.gstatic.com",
    crossOrigin: "anonymous",
  },
  {
    rel: "stylesheet",
    href: "https://fonts.googleapis.com/css2?family=Noto+Serif+SC:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600&family=Newsreader:ital,opsz,wght@0,6..72,400..600;1,6..72,400..500&display=swap",
  },
];

type RootUser = { id: string; email: string; name: string | null } | null;

export const loader: LoaderFunction = async ({ request }) => {
  const user = (await getUser(request)) as RootUser;
  return json<{ user: RootUser }>({ user });
};

export default function App() {
  const { user } = useLoaderData<{ user: RootUser }>();
  const location = useLocation();
  const [searchParams] = useSearchParams();

  useEffect(() => {
    const currentTab = searchParams.get("tab");
    if (currentTab) {
      window.history.replaceState(
        null,
        "",
        `${location.pathname}?tab=${currentTab}`
      );
    }
  }, [location.pathname, searchParams]);

  return (
    <html lang="zh-CN" className="h-full bg-ivory">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width,initial-scale=1" />
        <Meta />
        <Links />
      </head>
      <body className="min-h-full bg-ivory text-slate font-sans antialiased flex flex-col selection:bg-clay selection:text-paper">
        <Navbar user={user} />
        <main className="flex-1 mx-auto w-full max-w-7xl px-6 py-10 sm:px-8 lg:px-12">
          <Outlet />
        </main>
        <footer className="border-t border-warm-300 py-8 text-center text-xs text-warm-500 font-mono">
          <div className="mx-auto max-w-7xl px-6 flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-clay"></span>
              <span className="font-serif italic text-warm-700 text-sm">SpecCraft · ASPICE 需求工程</span>
            </div>
            <div>
              Crafted with Remix, Prisma &amp; OpenAI · © {new Date().getFullYear()}
            </div>
          </div>
        </footer>
        <Toaster
          position="top-right"
          toastOptions={{
            style: {
              background: "#141413",
              color: "#FAF9F5",
              border: "1px solid #D1CFC5",
              fontFamily: "var(--font-mono, monospace)",
              fontSize: "13px",
            },
          }}
        />
        <ScrollRestoration />
        <Scripts />
        <LiveReload />
      </body>
    </html>
  );
}

// 错误处理
export function ErrorBoundary({ error }: { error: Error }) {
  console.error(error);

  return (
    <html lang="zh-CN" className="h-full bg-ivory">
      <head>
        <title>出错了 — SpecCraft</title>
        <Meta />
        <Links />
      </head>
      <body className="h-full bg-ivory text-slate font-sans antialiased p-8 flex items-center justify-center">
        <div className="max-w-md w-full bg-paper border border-warm-300 rounded-lg p-8 shadow-warm text-center">
          <div className="font-mono text-xs uppercase tracking-widest text-clay mb-2">500 Server Error</div>
          <h1 className="font-serif text-3xl font-medium text-slate mb-3">服务遇到异常</h1>
          <p className="text-sm text-warm-700 mb-6 leading-relaxed">
            {error instanceof Error ? error.message : "遇到未知错误，请稍后刷新重试。"}
          </p>
          <Link
            to="/"
            className="inline-flex items-center px-4 py-2 border border-slate text-xs font-mono uppercase tracking-wider rounded text-paper bg-slate hover:bg-clay hover:border-clay transition-colors"
          >
            ← 返回首页
          </Link>
        </div>
        <Scripts />
      </body>
    </html>
  );
}

// 404错误页面
export function CatchBoundary() {
  return (
    <html lang="zh-CN" className="h-full bg-ivory">
      <head>
        <title>页面未找到 — SpecCraft</title>
        <Meta />
        <Links />
      </head>
      <body className="h-full bg-ivory text-slate font-sans antialiased p-8 flex items-center justify-center">
        <div className="max-w-md w-full bg-paper border border-warm-300 rounded-lg p-8 shadow-warm text-center">
          <div className="font-mono text-xs uppercase tracking-widest text-clay mb-2">404 Not Found</div>
          <h1 className="font-serif text-3xl font-medium text-slate mb-3">页面不存在</h1>
          <p className="text-sm text-warm-700 mb-6 leading-relaxed">
            您访问的页面或项目可能已被移除，或者链接输入有误。
          </p>
          <Link
            to="/"
            className="inline-flex items-center px-4 py-2 border border-slate text-xs font-mono uppercase tracking-wider rounded text-paper bg-slate hover:bg-clay hover:border-clay transition-colors"
          >
            ← 返回首页
          </Link>
        </div>
        <Scripts />
      </body>
    </html>
  );
}