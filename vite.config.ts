import { vitePlugin as remix } from "@remix-run/dev";
import { defineConfig } from "vite";
import tsconfigPaths from "vite-tsconfig-paths";

declare module "@remix-run/node" {
  interface Future {
    v3_singleFetch: true;
  }
}

export default defineConfig({
  plugins: [
    remix({
      future: {
        v3_fetcherPersist: true,
        v3_relativeSplatPath: true,
        v3_throwAbortReason: true,
        v3_singleFetch: true,
        v3_lazyRouteDiscovery: true,
      },
    }),
    tsconfigPaths(),
  ],
  server: {
    // 允许局域网访问（默认只绑 127.0.0.1）。0.0.0.0 = 监听所有网卡。
    host: "0.0.0.0",
    // 固定端口，避免被占用时自动跳到 5174/5175（那样同事拿到的地址就对不上了）
    port: 5173,
    strictPort: true,
    // 允许 Host 头为局域网 IP / 自定义域名，否则 Remix 的 CSRF 校验会挡掉
    allowedHosts: true,
  },
});
