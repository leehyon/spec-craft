// app/routes/login.tsx
import { useState, useEffect } from "react";
import type { ActionFunction, LoaderFunction } from "@remix-run/node";
import { json, redirect } from "@remix-run/node";
import { useActionData, useSearchParams, Link, Form } from "@remix-run/react";
import { login, createUserSession, getUserId } from "~/utils/auth.server";
import { Button } from "~/components/Button";
import { Input } from "~/components/Input";
import { FormField } from "~/components/FormField";
import { Card } from "~/components/Card";
import { z } from "zod";

export const loader: LoaderFunction = async ({ request }) => {
  const userId = await getUserId(request);
  if (userId) return redirect("/dashboard");
  
  // 检查是否从重置密码页面重定向过来
  const url = new URL(request.url);
  const justReset = url.searchParams.get("reset") === "success";
  
  return json({ justReset });
};

const loginSchema = z.object({
  email: z.string().email("请输入有效的电子邮箱"),
  password: z.string().min(6, "密码至少需要6个字符"),
  redirectTo: z.string().default("/dashboard"),
});

type ActionData = {
  formError?: string;
  fieldErrors?: {
    email?: string;
    password?: string;
  };
  fields?: {
    email: string;
    password: string;
  };
};

export const action: ActionFunction = async ({ request }) => {
  const form = await request.formData();
  const email = form.get("email");
  const password = form.get("password");
  const redirectTo = form.get("redirectTo") || "/dashboard";

  if (
    typeof email !== "string" ||
    typeof password !== "string" ||
    typeof redirectTo !== "string"
  ) {
    return json<ActionData>(
      { formError: "表单提交不正确，请重试。" },
      { status: 400 }
    );
  }

  const result = loginSchema.safeParse({
    email,
    password,
    redirectTo,
  });

  if (!result.success) {
    const fieldErrors = Object.fromEntries(
      Object.entries(result.error.flatten().fieldErrors).map(([key, value]) => [
        key,
        value?.join(", "),
      ])
    );
    return json<ActionData>(
      { fieldErrors, fields: { email, password } },
      { status: 400 }
    );
  }

  const user = await login({ email, password });
  if (!user) {
    return json<ActionData>(
      { formError: "邮箱或密码不正确", fields: { email, password } },
      { status: 400 }
    );
  }

  return createUserSession(user.id, redirectTo);
};

export default function Login() {
  const actionData = useActionData<ActionData>();
  const [searchParams] = useSearchParams();
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    setIsSubmitting(false);
  }, [actionData]);

  // 检查是否有从重置密码页面传来的成功消息
  const justReset = searchParams.get("reset") === "success";

  return (
    <div className="mx-auto max-w-md py-6">
      <Card title="用户身份认证" badge="Sign In">
        <div className="text-center mb-6">
          <div className="font-mono text-xs uppercase tracking-widest text-clay mb-1">SpecCraft Access</div>
          <h1 className="font-serif text-2xl font-medium text-slate">登录您的工作空间</h1>
          <p className="mt-2 text-xs text-warm-700 font-sans">
            还没有账户？{" "}
            <Link
              to={{
                pathname: "/register",
                search: searchParams.toString(),
              }}
              className="font-mono text-xs text-clay underline hover:text-clay-dark"
            >
              立即注册新账户
            </Link>
          </p>
        </div>

        {justReset && (
          <div className="mb-4 rounded border border-olive bg-warm-50 p-3 text-xs font-mono text-olive flex items-center gap-2">
            <span>✓</span> 密码已重置，请使用新密码完成登录。
          </div>
        )}

        <Form method="post" noValidate onSubmit={() => setIsSubmitting(true)}>
          <input
            type="hidden"
            name="redirectTo"
            value={searchParams.get("redirectTo") ?? "/dashboard"}
          />

          <div className="space-y-4">
            {actionData?.formError ? (
              <div className="rounded border border-clay bg-clay-light p-3 text-xs font-mono text-clay-dark flex items-center gap-2">
                <span>✕</span> {actionData.formError}
              </div>
            ) : null}

            <FormField
              htmlFor="email"
              label="电子邮箱"
              error={actionData?.fieldErrors?.email}
            >
              <Input
                id="email"
                name="email"
                type="email"
                placeholder="name@example.com"
                autoComplete="email"
                defaultValue={actionData?.fields?.email || ""}
                aria-invalid={Boolean(actionData?.fieldErrors?.email)}
                required
              />
            </FormField>

            <FormField
              htmlFor="password"
              label="密码"
              error={actionData?.fieldErrors?.password}
            >
              <Input
                id="password"
                name="password"
                type="password"
                placeholder="••••••••"
                autoComplete="current-password"
                defaultValue={actionData?.fields?.password || ""}
                aria-invalid={Boolean(actionData?.fieldErrors?.password)}
                required
              />
            </FormField>

            <div className="flex items-center justify-between text-xs font-mono pt-1">
              <label className="flex items-center gap-2 text-warm-700 cursor-pointer">
                <input
                  type="checkbox"
                  name="remember-me"
                  className="rounded border-warm-300 text-slate focus:ring-slate"
                />
                <span>记住会话</span>
              </label>

              <Link
                to="/forgot-password"
                className="text-warm-500 hover:text-slate transition-colors"
              >
                忘记密码？
              </Link>
            </div>

            <div className="pt-2">
              <Button type="submit" variant="primary" className="w-full" isLoading={isSubmitting}>
                登 录 →
              </Button>
            </div>
          </div>
        </Form>
      </Card>
    </div>
  );
}