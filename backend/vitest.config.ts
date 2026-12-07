import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    // Mỗi tệp test dùng một CSDL tạm riêng, chạy tuần tự cho ổn định.
    fileParallelism: false,
    testTimeout: 60_000,
    hookTimeout: 120_000,
  },
});
