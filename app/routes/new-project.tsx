import type { ActionFunction, LoaderFunction } from "@remix-run/node";
import { json, redirect } from "@remix-run/node";
import { useActionData, Form, useNavigation } from "@remix-run/react";
import { db } from "~/utils/db.server";
import { requireUserId } from "~/utils/auth.server";
import { Button } from "~/components/Button";
import { Input } from "~/components/Input";
import { FormField } from "~/components/FormField";
import { Card } from "~/components/Card";
import { z } from "zod";

export const loader: LoaderFunction = async ({ request }) => {
  await requireUserId(request);
  return json({});
};

const projectSchema = z.object({
  name: z.string().min(1, "项目名称不能为空"),
  description: z.string().optional(),
});

type ActionData = {
  formError?: string;
  fieldErrors?: {
    name?: string;
    description?: string;
  };
  fields?: {
    name: string;
    description: string;
  };
};

export const action: ActionFunction = async ({ request }) => {
  const userId = await requireUserId(request);
  const form = await request.formData();
  const name = form.get("name");
  const description = form.get("description");

  if (
    typeof name !== "string" ||
    (description !== null && typeof description !== "string")
  ) {
    return json<ActionData>(
      { formError: "表单提交不正确，请重试。" },
      { status: 400 }
    );
  }

  const result = projectSchema.safeParse({
    name,
    description,
  });

  if (!result.success) {
    const fieldErrors = {
      name: result.error.flatten().fieldErrors.name?.join(", "),
      description: result.error.flatten().fieldErrors.description?.join(", "),
    };
    return json<ActionData>(
      { fieldErrors, fields: { name, description: description ?? "" } },
      { status: 400 }
    );
  }

  const project = await db.project.create({
    data: {
      name,
      description,
      userId,
    },
  });

  return redirect(`/projects/${project.id}`);
};

export default function NewProject() {
  const actionData = useActionData<ActionData>();
  const navigation = useNavigation();
  const isCreating = navigation.state === "submitting";

  return (
    <div className="mx-auto max-w-2xl">
      <div className="border-b border-warm-300 pb-5 mb-6">
        <div className="font-mono text-xs uppercase tracking-widest text-warm-500 mb-1 flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-clay"></span>
          <span>New Workspace Project</span>
        </div>
        <h1 className="font-serif text-3xl font-medium text-slate">创建新需求工程</h1>
        <p className="mt-1 text-xs text-warm-700 font-sans">
          建立新的分析工程基准，随后可粘贴需求文本并由 AI 自动生成用户故事、领域实体及数据库模型。
        </p>
      </div>

      <Card title="工程基础配置" badge="Setup">
        <Form method="post" className="space-y-6">
          {actionData?.formError ? (
            <div className="rounded border border-clay bg-clay-light p-4 text-xs font-mono text-clay-dark">
              ✕ {actionData.formError}
            </div>
          ) : null}

          <FormField
            htmlFor="name"
            label="工程名称"
            hint="必填项"
            error={actionData?.fieldErrors?.name}
          >
            <Input
              id="name"
              name="name"
              placeholder="例如：智慧物流仓储中台系统"
              defaultValue={actionData?.fields?.name || ""}
              aria-invalid={Boolean(actionData?.fieldErrors?.name)}
              required
            />
          </FormField>

          <FormField
            htmlFor="description"
            label="工程简述与业务背景"
            hint="选填"
            error={actionData?.fieldErrors?.description}
          >
            <textarea
              id="description"
              name="description"
              rows={4}
              placeholder="简要概括该系统的业务目标、核心利益相关方等背景信息..."
              className="w-full rounded border border-warm-300 bg-paper p-3 text-sm text-slate font-sans focus:border-slate focus:outline-none focus:ring-1 focus:ring-slate placeholder:text-warm-400 transition-colors"
              defaultValue={actionData?.fields?.description || ""}
              aria-invalid={Boolean(actionData?.fieldErrors?.description)}
            />
          </FormField>

          <div className="flex justify-end gap-3 pt-2 border-t border-warm-200">
            <Button
              type="submit"
              variant="primary"
              isLoading={isCreating}
            >
              创建并进入工程 →
            </Button>
          </div>
        </Form>
      </Card>
    </div>
  );
}