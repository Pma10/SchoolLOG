import react from "@vitejs/plugin-react";
import { loadEnv } from "vite";
import { defineConfig } from "vitest/config";

export default defineConfig(({ mode }) => {
  // 루트 .env의 PORT를 개발 서버 프록시도 따른다 (기본 3000)
  const port = loadEnv(mode, "..", "").PORT || "3000";
  return {
    plugins: [react()],
    // 루트 .env를 공유. GOOGLE_CLIENT_ID(공개 값)만 클라이언트에 노출된다.
    envDir: "..",
    envPrefix: ["VITE_", "GOOGLE_CLIENT_ID"],
    server: { proxy: { "/api": `http://localhost:${port}` } },
    test: { environment: "node" },
  };
});
