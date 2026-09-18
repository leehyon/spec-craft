// app/routes/reset-password.$token.tsx
import { useState, useEffect } from "react";
import type { ActionFunction, LoaderFunction } from "@remix-run/node";
import { json, redirect } from "@remix-run/node";
import { useActionData, Form, useNavigation, Link } from "@remix-run/react";
import { getUserId } from "~/utils/auth.server";
import { Button } from "~/components/Button";
import { Input } from "~/components/Input";
import { FormField } from "~/components/FormField";
import { Card } from "~/components/Card";
import { z } from "zod";
import { resetPassword } from "~/utils/auth.server"; // Import the resetPassword function

export const loader: LoaderFunction = async ({ request }) => {
  const userId = await getUserId(request);
  if (userId) return redirect("/dashboard");
  return json({});
};

const resetPasswordSchema = z.object({
  password: z.string().min(6, "密码至少需要6个字符"),
  confirmPassword: z.string().min(6, "密码至少需要6个字符"),
}).refine(data => data.password === data.confirmPassword, {
  message: "两次输入的密码不一致",
  path: ["confirmPassword"],
});

type ActionData = {
  formError?: string;
  fieldErrors?: {
    password?: string;
    confirmPassword?: string;
  };
  fields?: {
    password: string;
    confirmPassword: string;
  };
  success?: boolean;
};

export const action: ActionFunction = async ({ request, params }) => {
  const token = params.token;
  if (!token) {
    return json<ActionData>(
      { formError: "重置令牌无效" },
      { status: 400 }
    );
  }

  const form = await request.formData();
  const password = form.get("password");
  const confirmPassword = form.get("confirmPassword");

  if (
    typeof password !== "string" ||
    typeof confirmPassword !== "string"
  ) {
    return json<ActionData>(
      { formError: "表单提交不正确，请重试。" },
      { status: 400 }
    );
  }

  const result = resetPasswordSchema.safeParse({
    password,
    confirmPassword,
  });

  if (!result.success) {
    const fieldErrors = Object.fromEntries(
      Object.entries(result.error.flatten().fieldErrors).map(([key, value]) => [
        key,
        value?.join(", "),
      ])
    );
    return json<ActionData>(
      { 
        fieldErrors, 
        fields: { password, confirmPassword } 
      },
      { status: 400 }
    );
  }

  // 重置密码
  const resetResult = await resetPassword(token, password);
  
  if (!resetResult.success) {
    return json<ActionData>(
      { 
        formError: resetResult.error || "密码重置失败，请尝试重新获取重置链接。", 
        fields: { password, confirmPassword } 
      },
      { status: 400 }
    );
  }

  // 返回成功响应
  return json<ActionData>({ success: true });
};

export default function ResetPassword() {
  const actionData = useActionData<ActionData>();
  const navigation = useNavigation();
  const isSubmitting = navigation.state === "submitting";
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  useEffect(() => {
    if (actionData?.fields) {
      setPassword(actionData.fields.password);
      setConfirmPassword(actionData.fields.confirmPassword);
    }
  }, [actionData]);

  return (
    <div className="mx-auto max-w-md py-6">
      <Card title="重设新密码" badge="Security">
        <div className="text-center mb-6">
          <div className="font-mono text-xs uppercase tracking-widest text-clay mb-1">Set New Password</div>
          <h1 className="font-serif text-2xl font-medium text-slate">输入您的新登录密码</h1>
          <p className="mt-2 text-xs text-warm-700 font-sans">
            完成设置后，旧密码将立即失效并更新为新密码。
          </p>
        </div>

        {actionData?.success ? (
          <div className="space-y-4">
            <div className="rounded border border-olive bg-warm-50 p-4 text-xs font-mono text-olive space-y-1">
              <div className="font-semibold flex items-center gap-1.5">
                <span>✓</span> 密码重置成功
              </div>
              <p className="text-warm-700 font-sans">
                您的账户密码已更新，请使用新密码重新登录。
              </p>
            </div>

            <div className="pt-2">
              <Link
                to="/login"
                className="inline-flex w-full items-center justify-center px-4 py-2 text-xs font-mono uppercase tracking-wider rounded border border-slate bg-slate text-paper hover:bg-clay hover:border-clay transition-colors"
              >
                前往登录页面 →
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
                htmlFor="password"
                label="新密码"
                hint="至少 6 位"
                error={actionData?.fieldErrors?.password}
              >
                <Input
                  id="password"
                  name="password"
                  type="password"
                  placeholder="••••••••"
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  aria-invalid={Boolean(actionData?.fieldErrors?.password)}
                  required
                />
              </FormField>

              <FormField
                htmlFor="confirmPassword"
                label="确认新密码"
                error={actionData?.fieldErrors?.confirmPassword}
              >
                <Input
                  id="confirmPassword"
                  name="confirmPassword"
                  type="password"
                  placeholder="••••••••"
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  aria-invalid={Boolean(actionData?.fieldErrors?.confirmPassword)}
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
                  确认并更新密码 →
                </Button>
              </div>

              <div className="text-center pt-1">
                <Link
                  to="/login"
                  className="font-mono text-xs text-warm-500 hover:text-slate transition-colors"
                >
                  放弃修改，返回登录
                </Link>
              </div>
            </div>
          </Form>
        )}
      </Card>
    </div>
  );
}