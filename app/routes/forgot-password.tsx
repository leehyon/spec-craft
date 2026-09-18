// app/routes/forgot-password.tsx
import { useState, useEffect } from "react";
import type { ActionFunction, LoaderFunction } from "@remix-run/node";
import { json, redirect } from "@remix-run/node";
import { useActionData, Link, Form, useNavigation } from "@remix-run/react";
import { getUserId, createPasswordResetToken } from "~/utils/auth.server";
import { Button } from "~/components/Button";
import { Input } from "~/components/Input";
import { FormField } from "~/components/FormField";
import { Card } from "~/components/Card";
import { z } from "zod";

export const loader: LoaderFunction = async ({ request }) => {
  const userId = await getUserId(request);
  if (userId) return redirect("/dashboard");
  return json({});
};

const forgotPasswordSchema = z.object({
  email: z.string().email("请输入有效的电子邮箱"),
});

type ActionData = {
  formError?: string;
  fieldErrors?: {
    email?: string;
  };
  fields?: {
    email: string;
  };
  success?: boolean;
  previewUrl?: string; // 开发环境中的邮件预览URL
};

export const action: ActionFunction = async ({ request }) => {
  const form = await request.formData();
  const email = form.get("email");

  if (typeof email !== "string") {
    return json<ActionData>(
      { formError: "表单提交不正确，请重试。" },
      { status: 400 }
    );
  }

  const result = forgotPasswordSchema.safeParse({ email });

  if (!result.success) {
    const fieldErrors = Object.fromEntries(
      Object.entries(result.error.flatten().fieldErrors).map(([key, value]) => [
        key,
        value?.join(", "),
      ])
    );
    return json<ActionData>(
      { fieldErrors, fields: { email } },
      { status: 400 }
    );
  }

  // 创建密码重置令牌并发送邮件
  const resetResult = await createPasswordResetToken(email);
  
  if (!resetResult.success) {
    return json<ActionData>(
      { 
        formError: "发送重置邮件失败，请稍后重试。", 
        fields: { email } 
      },
      { status: 500 }
    );
  }

  // 返回成功响应，包括开发环境中的邮件预览URL
  return json<ActionData>({
    success: true,
    fields: { email },
    previewUrl: "previewUrl" in resetResult && resetResult.previewUrl ? resetResult.previewUrl : undefined,
  });
};

export default function ForgotPassword() {
  const actionData = useActionData<ActionData>();
  const navigation = useNavigation();
  const isSubmitting = navigation.state === "submitting";
  const [email, setEmail] = useState("");

  useEffect(() => {
      if (actionData?.fields?.email) {
        setEmail(actionData.fields.email);
      }
      // 成功后清空受控值，避免下次操作前预填旧邮箱
      if (actionData?.success) {
        setEmail("");
      }
    }, [actionData]);

  return (
    <div className="mx-auto max-w-md py-6">
      <Card title="找回账户密码" badge="Recovery">
        <div className="text-center mb-6">
          <div className="font-mono text-xs uppercase tracking-widest text-clay mb-1">Account Recovery</div>
          <h1 className="font-serif text-2xl font-medium text-slate">重置您的登录密码</h1>
          <p className="mt-2 text-xs text-warm-700 font-sans">
            输入您的注册邮箱，系统将自动向您发送包含临时安全 Token 的重置邮件。
          </p>
        </div>

        {actionData?.success ? (
          <div className="space-y-4">
            <div className="rounded border border-olive bg-warm-50 p-4 space-y-2">
              <div className="flex items-center gap-2 font-mono text-xs text-olive font-semibold">
                <span>✓</span> 密码重置链接已发送
              </div>
              <p className="text-xs text-warm-700 font-sans leading-relaxed">
                我们已向 <strong className="font-mono text-slate">{email}</strong> 发送了重置验证邮件，有效时长为 24 小时，请检查您的收件箱。
              </p>
              {actionData.previewUrl && (
                <div className="pt-2 border-t border-warm-200">
                  <a
                    href={actionData.previewUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-mono text-xs text-clay underline hover:text-clay-dark"
                  >
                    [开发模式] 打开 Ethereal 邮件网页预览 ↗
                  </a>
                </div>
              )}
            </div>

            <div className="text-center pt-2">
              <Link
                to="/login"
                className="font-mono text-xs text-warm-700 hover:text-slate underline"
              >
                ← 返回登录页
              </Link>
            </div>
          </div>
        ) : (
          <Form method="post" noValidate>
            <div className="space-y-4">
              {actionData?.formError ? (
                <div className="rounded border border-clay bg-clay-light p-3 text-xs font-mono text-clay-dark flex items-center gap-2">
                  <span>✕</span> {actionData.formError}
                </div>
              ) : null}

              <FormField
                htmlFor="email"
                label="注册电子邮箱"
                error={actionData?.fieldErrors?.email}
              >
                <Input
                  id="email"
                  name="email"
                  type="email"
                  placeholder="name@example.com"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  aria-invalid={Boolean(actionData?.fieldErrors?.email)}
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
                  发送重置验证邮件 →
                </Button>
              </div>

              <div className="text-center pt-1">
                <Link
                  to="/login"
                  className="font-mono text-xs text-warm-500 hover:text-slate transition-colors"
                >
                  想起密码了？返回登录
                </Link>
              </div>
            </div>
          </Form>
        )}
      </Card>
    </div>
  );
}