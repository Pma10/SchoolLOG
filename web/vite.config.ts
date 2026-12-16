import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  // 루트 .env를 공유. GOOGLE_CLIENT_ID(공개 값)만 클라이언트에 노출된다.
  envDir: "..",
  envPrefix: ["VITE_", "GOOGLE_CLIENT_ID"],
  server: { proxy: { "/api": "http://localhost:3000" } },
  test: { environment: "node" },
});
