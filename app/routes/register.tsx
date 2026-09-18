// app/routes/register.tsx
import { useState, useEffect } from "react";
import type { ActionFunction, LoaderFunction } from "@remix-run/node";
import { json, redirect } from "@remix-run/node";
import { useActionData, useSearchParams, Link, Form } from "@remix-run/react";
import { register, createUserSession, getUserId } from "~/utils/auth.server";
import { Button } from "~/components/Button";
import { Input } from "~/components/Input";
import { FormField } from "~/components/FormField";
import { Card } from "~/components/Card";

export const loader: LoaderFunction = async ({ request }) => {
  const userId = await getUserId(request);
  if (userId) return redirect("/dashboard");
  return json({});
};

// 简单的验证函数，替代 zod
const validateEmail = (email: string) => {
  if (!email || !email.includes('@')) return "请输入有效的电子邮箱";
  return null;
};

const validatePassword = (password: string) => {
  if (!password || password.length < 6) return "密码至少需要6个字符";
  return null;
};

const validateName = (name: string) => {
  if (!name || name.length < 2) return "名称至少需要2个字符";
  return null;
};

type ActionData = {
  formError?: string;
  fieldErrors?: {
    email?: string | null;
    password?: string | null;
    name?: string | null;
  };
  fields?: {
    email: string;
    password: string;
    name: string;
  };
};

export const action: ActionFunction = async ({ request }) => {
  try {
    const form = await request.formData();
    const email = form.get("email");
    const password = form.get("password");
    const name = form.get("name");
    const redirectTo = form.get("redirectTo") || "/dashboard";

    if (
      typeof email !== "string" ||
      typeof password !== "string" ||
      typeof name !== "string" ||
      typeof redirectTo !== "string"
    ) {
      return json<ActionData>(
        { formError: "表单提交不正确，请重试。" },
        { status: 400 }
      );
    }

    // 手动验证
    const emailError = validateEmail(email);
    const passwordError = validatePassword(password);
    const nameError = validateName(name);
    
    if (emailError || passwordError || nameError) {
      return json<ActionData>(
        { 
          fieldErrors: { email: emailError, password: passwordError, name: nameError }, 
          fields: { email, password, name } 
        },
        { status: 400 }
      );
    }

    try {
      const user = await register({ email, password, name });
      return createUserSession(user.id, redirectTo);
    } catch (error) {
      if (error instanceof Error && error.message.includes("已存在")) {
        return json<ActionData>(
          { formError: "该电子邮箱已被注册", fields: { email, password, name } },
          { status: 400 }
        );
      }
      throw error;
    }
  } catch (error) {
    console.error("注册过程中出错:", error);
    return json<ActionData>(
      { formError: "注册过程中出现错误，请重试。" },
      { status: 500 }
    );
  }
};

export default function Register() {
  const actionData = useActionData<ActionData>();
  const [searchParams] = useSearchParams();
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    setIsSubmitting(false);
  }, [actionData]);

  return (
    <div className="mx-auto max-w-md py-6">
      <Card title="注册新账户" badge="Register">
        <div className="text-center mb-6">
          <div className="font-mono text-xs uppercase tracking-widest text-clay mb-1">Create Account</div>
          <h1 className="font-serif text-2xl font-medium text-slate">开启 SpecCraft 需求分析</h1>
          <p className="mt-2 text-xs text-warm-700 font-sans">
            已有账户？{" "}
            <Link
              to={{
                pathname: "/login",
                search: searchParams.toString(),
              }}
              className="font-mono text-xs text-clay underline hover:text-clay-dark"
            >
              直接登录
            </Link>
          </p>
        </div>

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
              htmlFor="name"
              label="姓名 / 昵称"
              error={actionData?.fieldErrors?.name || undefined}
            >
              <Input
                id="name"
                name="name"
                type="text"
                placeholder="例如：Alex Chen"
                autoComplete="name"
                defaultValue={actionData?.fields?.name || ""}
                aria-invalid={Boolean(actionData?.fieldErrors?.name)}
                required
              />
            </FormField>

            <FormField
              htmlFor="email"
              label="电子邮箱"
              error={actionData?.fieldErrors?.email || undefined}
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
              hint="至少 6 位字符"
              error={actionData?.fieldErrors?.password || undefined}
            >
              <Input
                id="password"
                name="password"
                type="password"
                placeholder="••••••••"
                autoComplete="new-password"
                defaultValue={actionData?.fields?.password || ""}
                aria-invalid={Boolean(actionData?.fieldErrors?.password)}
                required
              />
            </FormField>

            <div className="pt-2">
              <Button
                type="submit"
                variant="primary"
                className="w-full"
                isLoading={isSubmitting}
              >
                立即注册 →
              </Button>
            </div>
          </div>
        </Form>
      </Card>
    </div>
  );
}