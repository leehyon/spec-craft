// app/routes/_index.tsx
import type { MetaFunction } from "@remix-run/node";
import { Link } from "@remix-run/react";

export const meta: MetaFunction = () => {
  return [
    { title: "SpecCraft — ASPICE 4.0 智能需求工程工具" },
    {
      name: "description",
      content:
        "面向汽车行业的 ASPICE 需求链工具：客户需求文档一键结构化为 CRS → SRS → SWRS → TC，自动生成双向追溯矩阵。",
    },
  ];
};

export default function Index() {
  const capabilities = [
    {
      idx: "01",
      title: "客户需求提取",
      subtitle: "CRS Extraction",
      desc: "粘贴文档或上传 PDF，AI 自动拆解为结构化 CRS 条目：shall 语句、Domain 分类、优先级与来源追溯，信息缺失自动标记 OI。",
      svgType: "crs",
    },
    {
      idx: "02",
      title: "层级需求派生",
      subtitle: "SRS → SWRS → TC",
      desc: "CRS → 系统需求 → 软件需求 → 测试用例逐层派生。每层条目人工 Accept 后才进入下一层，全程 AI 审计留痕。",
      svgType: "derive",
    },
    {
      idx: "03",
      title: "追溯矩阵与开放问题",
      subtitle: "Traceability & OI",
      desc: "自动生成双向追溯矩阵，统计孤儿条目缺口（ASPICE 评估硬性证据）；开放问题集中管理，支持 Resolve / Reopen。",
      svgType: "trace",
    },
  ];

  return (
    <div className="space-y-24 py-6">
      {/* ── 顶部 Masthead ── */}
      <header className="border-b border-warm-300 pb-20">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-16 items-center">
          <div className="lg:col-span-7 space-y-6">
            <div className="flex items-center gap-2.5 font-mono text-xs uppercase tracking-widest text-warm-500">
              <span className="w-6 h-[1.5px] bg-clay inline-block"></span>
              <span>ASPICE 4.0 Requirements Engineering</span>
            </div>

            <h1 className="font-serif text-5xl sm:text-6xl lg:text-7xl text-slate font-normal tracking-tight leading-[1.08]">
              让每一条需求，<br />
              都<em>可追溯</em>。
            </h1>

            <p className="text-warm-700 text-lg sm:text-xl leading-relaxed max-w-2xl font-sans pt-2">
              面向汽车嵌入式团队的 ASPICE 4.0 需求工程平台。将合同、规格书、邮件中的模糊需求，
              结构化为 <span className="font-mono text-base text-slate">CRS &rarr; SRS &rarr; SWRS &rarr; TC</span> 完整需求链，追溯矩阵一键生成。
            </p>

            <div className="pt-4 flex flex-wrap items-center gap-4">
              <Link
                to="/register"
                className="px-6 py-3 text-sm font-mono uppercase tracking-wider rounded border border-slate bg-slate text-paper hover:bg-clay hover:border-clay transition-colors shadow-sm"
              >
                立即开始体验 →
              </Link>
              <Link
                to="/login"
                className="px-5 py-3 text-sm font-mono uppercase tracking-wider rounded border border-warm-300 text-warm-700 hover:text-slate hover:border-slate bg-paper hover:bg-warm-100 transition-colors"
              >
                登录已有账户
              </Link>
            </div>
          </div>

          {/* 标题右侧：需求链示意卡片 */}
          <div className="lg:col-span-5 flex justify-center lg:justify-end">
            <div className="relative w-full max-w-[420px] select-none py-6">
              {/* 底层卡片：模糊的需求草稿 */}
              <div className="absolute top-0 left-0 right-10 rounded-xl border border-warm-300 bg-warm-100 p-6 transform -rotate-3 shadow-sm transition-transform hover:-rotate-1 duration-300">
                <div className="flex items-center justify-between pb-3 mb-3 border-b border-warm-200">
                  <span className="font-mono text-xs uppercase tracking-wider text-warm-500 bg-paper px-2 py-0.5 rounded border border-warm-200">
                    Customer_Requirements.pdf
                  </span>
                  <span className="w-2 h-2 rounded-full bg-warm-400"></span>
                </div>
                <div className="space-y-2.5">
                  <div className="h-2.5 bg-warm-300 rounded w-4/5"></div>
                  <div className="h-2.5 bg-warm-200 rounded w-full"></div>
                  <div className="h-2.5 bg-warm-200 rounded w-11/12"></div>
                  <div className="h-2.5 bg-warm-300 rounded w-3/4"></div>
                  <div className="h-2.5 bg-warm-200 rounded w-5/6"></div>
                </div>
              </div>

              {/* 顶层卡片：结构化的需求链 */}
              <div className="relative mt-12 ml-8 rounded-xl border border-slate bg-paper p-6 shadow-warm transform rotate-1 transition-transform hover:rotate-0 duration-300">
                <div className="flex items-center justify-between pb-3 mb-4 border-b border-warm-200">
                  <span className="font-mono text-xs uppercase tracking-wider text-slate font-semibold bg-warm-100 px-2.5 py-0.5 rounded border border-slate">
                    SpecCraft Traceability
                  </span>
                  <span className="font-mono text-xs text-clay font-medium">4 levels</span>
                </div>

                <div className="space-y-3 font-mono text-xs">
                  <div className="p-3 rounded-lg bg-warm-50 border border-warm-200 flex items-center justify-between">
                    <span className="text-slate font-medium">01 CRS · Customer Requirements</span>
                    <span className="text-olive font-semibold">6 items</span>
                  </div>
                  <div className="p-3 rounded-lg bg-warm-50 border border-warm-200 flex items-center justify-between">
                    <span className="text-slate font-medium">02 SRS · System Requirements</span>
                    <span className="text-olive font-semibold">8 items</span>
                  </div>
                  <div className="p-3 rounded-lg bg-warm-50 border border-warm-200 flex items-center justify-between">
                    <span className="text-slate font-medium">03 SWRS · Software Requirements</span>
                    <span className="text-olive font-semibold">15 items</span>
                  </div>
                  <div className="p-3 rounded-lg bg-warm-50 border border-warm-200 flex items-center justify-between">
                    <span className="text-slate font-medium">04 TC · Test Cases</span>
                    <span className="text-slate font-semibold">32 cases</span>
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-dashed border-warm-300 flex justify-between items-center text-xs font-mono text-warm-500">
                  <span>Traceability Gaps: 0</span>
                  <span className="text-olive font-medium">● Chain Complete</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* 锚点导航丸子标签 */}
        <div className="flex flex-wrap items-center gap-2.5 pt-16">
          <span className="font-mono text-xs text-warm-500 mr-2">快速导航:</span>
          <a
            href="#features"
            className="font-mono text-xs text-warm-700 px-4 py-1.5 rounded-full border border-warm-300 bg-paper hover:border-slate hover:text-slate transition-colors"
          >
            <span className="text-clay mr-1">§</span> 核心模块
          </a>
          <a
            href="#pipeline"
            className="font-mono text-xs text-warm-700 px-4 py-1.5 rounded-full border border-warm-300 bg-paper hover:border-slate hover:text-slate transition-colors"
          >
            <span className="text-clay mr-1">§</span> 作业流程
          </a>
        </div>
      </header>

      {/* ── 核心功能卡片网格 ── */}
      <section id="features" className="space-y-10 scroll-mt-24">
        <div className="space-y-3 border-b border-warm-200 pb-5">
          <div className="flex items-baseline gap-3">
            <span className="font-mono text-sm font-semibold text-clay">01</span>
            <h2 className="font-serif text-3xl font-normal text-slate">核心能力</h2>
            <span className="font-mono text-xs text-warm-500 bg-warm-100 px-2.5 py-0.5 rounded-full">
              ASPICE SWE.1 – SWE.5
            </span>
          </div>
          <p className="text-base text-warm-700 max-w-2xl font-sans">
            输入一份客户需求文档，逐层派生为研发与测试团队直接使用的结构化需求链。
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          {capabilities.map((c) => (
            <div
              key={c.idx}
              className="group rounded-xl border border-warm-300 bg-paper hover:border-warm-400 hover:shadow-warm transition-all duration-200 flex flex-col overflow-hidden"
            >
              {/* 矢量图槽位 */}
              <div className="h-44 bg-warm-100 border-b border-warm-200 p-6 flex items-center justify-center group-hover:bg-oat/40 transition-colors">
                <GeometricIllustration type={c.svgType} />
              </div>

              <div className="p-7 flex flex-col flex-1 justify-between space-y-6">
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs text-clay font-medium">{c.idx}</span>
                    <span className="font-mono text-xs uppercase tracking-wider text-warm-500">
                      {c.subtitle}
                    </span>
                  </div>
                  <h3 className="font-serif text-xl font-medium text-slate group-hover:text-clay-dark transition-colors">
                    {c.title}
                  </h3>
                  <p className="text-sm text-warm-700 leading-relaxed font-sans">{c.desc}</p>
                </div>

                <div className="pt-4 border-t border-warm-100 flex items-center justify-between text-xs font-mono text-warm-500">
                  <span>AI + 人工 Accept 卡点</span>
                  <span className="text-slate group-hover:translate-x-1.5 transition-transform text-sm">→</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* ── 流程链路说明 ── */}
      <section id="pipeline" className="space-y-10 border-t border-warm-300 pt-16 scroll-mt-24">
        <div className="space-y-3 border-b border-warm-200 pb-5">
          <div className="flex items-baseline gap-3">
            <span className="font-mono text-sm font-semibold text-clay">02</span>
            <h2 className="font-serif text-3xl font-normal text-slate">ASPICE 需求链作业流</h2>
            <span className="font-mono text-xs text-warm-500 bg-warm-100 px-2.5 py-0.5 rounded-full">
              Workflow
            </span>
          </div>
          <p className="text-base text-warm-700 max-w-2xl font-sans">
            录入即提取，Accept 即派生，每一步都有 AI 审计与追溯依据。
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
          <div className="p-7 rounded-xl border border-warm-300 bg-paper space-y-3">
            <span className="font-mono text-xs uppercase tracking-wider text-clay font-medium block">Step 01 / Input</span>
            <h4 className="font-serif text-lg font-medium text-slate">录入客户需求</h4>
            <p className="text-sm text-warm-700 leading-relaxed font-sans">
              粘贴需求文本，或上传 PDF / TXT 自动提取。支持 AI 润色整理语言后直接提取 CRS。
            </p>
          </div>

          <div className="p-7 rounded-xl border border-warm-300 bg-paper space-y-3">
            <span className="font-mono text-xs uppercase tracking-wider text-clay font-medium block">Step 02 / Extract</span>
            <h4 className="font-serif text-lg font-medium text-slate">提取 CRS 并审阅</h4>
            <p className="text-sm text-warm-700 leading-relaxed font-sans">
              AI 拆解为 shall 语句条目，双击单元格可 inline 编辑，逐条 Accept / Reject。
            </p>
          </div>

          <div className="p-7 rounded-xl border border-warm-300 bg-paper space-y-3">
            <span className="font-mono text-xs uppercase tracking-wider text-clay font-medium block">Step 03 / Derive</span>
            <h4 className="font-serif text-lg font-medium text-slate">逐层派生需求链</h4>
            <p className="text-sm text-warm-700 leading-relaxed font-sans">
              Accepted 的 CRS 派生 SRS，SRS 派生 SWRS，SWRS 生成测试用例。每层独立序列号与审计。
            </p>
          </div>

          <div className="p-7 rounded-xl border border-warm-300 bg-paper space-y-3">
            <span className="font-mono text-xs uppercase tracking-wider text-clay font-medium block">Step 04 / Verify</span>
            <h4 className="font-serif text-lg font-medium text-slate">追溯矩阵与交付</h4>
            <p className="text-sm text-warm-700 leading-relaxed font-sans">
              自动生成 CRS→SRS→SWRS→TC 追溯矩阵，孤儿缺口一目了然，可直接作为 ASPICE 评估证据。
            </p>
          </div>
        </div>
      </section>

      {/* ── 底部行动召唤 ── */}
      <section className="rounded-2xl border border-slate bg-slate text-paper p-10 sm:p-16 text-center space-y-6">
        <span className="font-mono text-xs uppercase tracking-widest text-clay block">Ready to start?</span>
        <h2 className="font-serif text-3xl sm:text-4xl lg:text-5xl font-normal max-w-2xl mx-auto leading-tight">
          立刻开启您的下一项需求工程
        </h2>
        <p className="text-warm-300 text-base max-w-lg mx-auto font-sans leading-relaxed">
          注册专属账户，体验极简、专业且高度结构化的 ASPICE 智能需求工程体系。
        </p>
        <div className="pt-2">
          <Link
            to="/register"
            className="inline-flex items-center px-7 py-3.5 text-sm font-mono uppercase tracking-wider rounded border border-clay bg-clay text-paper hover:bg-clay-dark hover:border-clay-dark transition-colors shadow-md"
          >
            免费注册 SpecCraft 账户 →
          </Link>
        </div>
      </section>
    </div>
  );
}

// 纯 SVG 向量矢量绘制函数（图内文字统一英文）
function GeometricIllustration({ type }: { type: string }) {
  if (type === "crs") {
    // Document (PDF) → structured CRS items
    return (
      <svg viewBox="0 0 200 80" className="w-full h-full max-w-[200px]">
        <rect x="15" y="12" width="55" height="56" rx="4" fill="#E3DACC" stroke="#87867F" strokeWidth="1.5" />
        <text x="42.5" y="66" fontSize="7" fill="#87867F" fontFamily="monospace" textAnchor="middle">PDF / TXT</text>
        <line x1="25" y1="24" x2="58" y2="24" stroke="#87867F" strokeWidth="2" strokeLinecap="round" />
        <line x1="25" y1="34" x2="52" y2="34" stroke="#D1CFC5" strokeWidth="2" strokeLinecap="round" />
        <line x1="25" y1="44" x2="56" y2="44" stroke="#D1CFC5" strokeWidth="2" strokeLinecap="round" />
        <line x1="25" y1="54" x2="48" y2="54" stroke="#D1CFC5" strokeWidth="2" strokeLinecap="round" />

        <path d="M 80 40 L 100 40" stroke="#87867F" strokeWidth="1.5" strokeDasharray="3 3" />
        <path d="M 96 36 L 102 40 L 96 44" fill="none" stroke="#87867F" strokeWidth="1.5" />

        <rect x="110" y="10" width="75" height="16" rx="3" fill="#FFFFFF" stroke="#141413" strokeWidth="1.5" />
        <text x="118" y="21.5" fontSize="9" fill="#141413" fontFamily="monospace">CRS-0001</text>
        <rect x="110" y="32" width="75" height="16" rx="3" fill="#FFFFFF" stroke="#141413" strokeWidth="1.5" />
        <text x="118" y="43.5" fontSize="9" fill="#141413" fontFamily="monospace">CRS-0002</text>
        <rect x="110" y="54" width="75" height="16" rx="3" fill="#FFFFFF" stroke="#D97757" strokeWidth="1.5" />
        <text x="118" y="65.5" fontSize="9" fill="#141413" fontFamily="monospace">CRS-000N</text>
      </svg>
    );
  }

  if (type === "derive") {
    // Full derivation chain: CRS → SRS → SWRS → TC
    return (
      <svg viewBox="0 0 200 80" className="w-full h-full max-w-[200px]">
        <rect x="70" y="4" width="60" height="14" rx="3" fill="#E3DACC" stroke="#87867F" strokeWidth="1.5" />
        <text x="100" y="14" fontSize="8" fill="#141413" fontFamily="monospace" textAnchor="middle">CRS</text>

        <line x1="100" y1="18" x2="100" y2="26" stroke="#87867F" strokeWidth="1.5" />
        <path d="M 97 24 L 100 28 L 103 24" fill="none" stroke="#87867F" strokeWidth="1.5" />

        <rect x="70" y="28" width="60" height="14" rx="3" fill="#FFFFFF" stroke="#141413" strokeWidth="1.5" />
        <text x="100" y="38" fontSize="8" fill="#141413" fontFamily="monospace" textAnchor="middle">SRS</text>

        <line x1="100" y1="42" x2="100" y2="50" stroke="#87867F" strokeWidth="1.5" />
        <path d="M 97 48 L 100 52 L 103 48" fill="none" stroke="#87867F" strokeWidth="1.5" />

        <rect x="70" y="52" width="60" height="14" rx="3" fill="#FFFFFF" stroke="#141413" strokeWidth="1.5" />
        <text x="100" y="62" fontSize="8" fill="#141413" fontFamily="monospace" textAnchor="middle">SWRS</text>

        <line x1="130" y1="59" x2="142" y2="59" stroke="#788C5D" strokeWidth="1.5" />
        <path d="M 140 56.5 L 145 59 L 140 61.5" fill="none" stroke="#788C5D" strokeWidth="1.5" />

        <rect x="146" y="52" width="44" height="14" rx="3" fill="#FFFFFF" stroke="#788C5D" strokeWidth="1.5" />
        <text x="168" y="62" fontSize="8" fill="#141413" fontFamily="monospace" textAnchor="middle">TC</text>
      </svg>
    );
  }

  if (type === "trace") {
    // Traceability matrix grid with axis labels (English) + gap marker
    return (
      <svg viewBox="0 0 200 80" className="w-full h-full max-w-[200px]">
        <text x="36" y="18" fontSize="7" fill="#87867F" fontFamily="monospace" textAnchor="end">CRS</text>
        <text x="36" y="33" fontSize="7" fill="#87867F" fontFamily="monospace" textAnchor="end">SRS</text>
        <text x="36" y="48" fontSize="7" fill="#87867F" fontFamily="monospace" textAnchor="end">SWRS</text>
        <text x="36" y="63" fontSize="7" fill="#87867F" fontFamily="monospace" textAnchor="end">TC</text>

        {[0, 1, 2].map((col) =>
          [0, 1, 2, 3].map((row) => (
            <rect
              key={`${col}-${row}`}
              x={42 + col * 38}
              y={10 + row * 15}
              width={32}
              height={11}
              rx={2}
              fill={col === row ? "#788C5D" : "#FFFFFF"}
              stroke="#141413"
              strokeWidth="1.2"
              opacity={col === row ? 0.85 : 1}
            />
          )),
        )}
        <line x1="112" y1="24" x2="152" y2="46" stroke="#D97757" strokeWidth="2" strokeLinecap="round" />
        <circle cx="158" cy="49" r="7" fill="none" stroke="#D97757" strokeWidth="2" />
        <line x1="154" y1="45" x2="162" y2="53" stroke="#D97757" strokeWidth="2" strokeLinecap="round" />
        <text x="158" y="70" fontSize="7" fill="#D97757" fontFamily="monospace" textAnchor="middle">Gap</text>
      </svg>
    );
  }

  // fallback
  return (
    <svg viewBox="0 0 200 80" className="w-full h-full max-w-[200px]">
      <rect x="40" y="20" width="120" height="40" rx="4" fill="#FFFFFF" stroke="#141413" strokeWidth="1.5" />
    </svg>
  );
}
