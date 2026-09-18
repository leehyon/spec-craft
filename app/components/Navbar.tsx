// app/components/Navbar.tsx
import { Link, useLocation, Form } from "@remix-run/react";

interface NavbarProps {
  user: { name?: string | null; email: string } | null;
}

export function Navbar({ user }: NavbarProps) {
  const location = useLocation();

  return (
    <nav className="border-b border-warm-300 bg-paper sticky top-0 z-30">
      <div className="mx-auto max-w-7xl px-6 sm:px-8 lg:px-12">
        <div className="flex h-16 items-center justify-between">
          <div className="flex items-center gap-8">
            <Link to="/" className="group flex items-center gap-2.5">
              <span className="w-2.5 h-2.5 rounded-full bg-clay group-hover:bg-clay-dark transition-colors"></span>
              <span className="font-serif text-xl tracking-tight text-slate font-medium">
                Spec<span className="italic text-clay">Craft</span>
              </span>
              <span className="hidden sm:inline-block font-mono text-[10px] text-warm-500 uppercase tracking-widest px-2 py-0.5 border border-warm-300 rounded-full bg-warm-100">
                ASPICE Requirements Engineering
              </span>
            </Link>

            {user && (
              <div className="flex items-center gap-1">
                <Link
                  to="/dashboard"
                  className={`px-3 py-1.5 text-xs font-mono uppercase tracking-wider rounded-full transition-colors ${
                    location.pathname.startsWith("/dashboard") || location.pathname.startsWith("/projects")
                      ? "bg-slate text-paper font-semibold"
                      : "text-warm-700 hover:text-slate hover:bg-warm-100"
                  }`}
                >
                  工作台
                </Link>
                <Link
                  to="/new-project"
                  className={`px-3 py-1.5 text-xs font-mono uppercase tracking-wider rounded-full transition-colors ${
                    location.pathname === "/new-project"
                      ? "bg-slate text-paper font-semibold"
                      : "text-warm-700 hover:text-slate hover:bg-warm-100"
                  }`}
                >
                  + 新建项目
                </Link>
              </div>
            )}
          </div>

          <div className="flex items-center gap-4">
            {user ? (
              <div className="flex items-center gap-3">
                <span className="text-xs font-mono text-warm-500 hidden sm:inline-block">
                  {user.name || user.email}
                </span>
                <Form action="/logout" method="post">
                  <button
                    type="submit"
                    className="px-3 py-1.5 text-xs font-mono uppercase tracking-wider rounded border border-warm-300 text-warm-700 hover:border-slate hover:text-slate bg-paper hover:bg-warm-100 transition-colors"
                  >
                    登出
                  </button>
                </Form>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <Link
                  to="/login"
                  className="px-3 py-1.5 text-xs font-mono uppercase tracking-wider rounded text-warm-700 hover:text-slate hover:bg-warm-100 transition-colors"
                >
                  登录
                </Link>
                <Link
                  to="/register"
                  className="px-3.5 py-1.5 text-xs font-mono uppercase tracking-wider rounded border border-slate bg-slate text-paper hover:bg-clay hover:border-clay transition-colors shadow-sm"
                >
                  注册
                </Link>
              </div>
            )}
          </div>
        </div>
      </div>
    </nav>
  );
}