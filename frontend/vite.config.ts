import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

// 从仓库根目录的 .env 读取端口配置
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '..', '');
  const backendPort = env.BACKEND_PORT || '8787';
  return {
    plugins: [react()],
    server: {
      port: Number(env.FRONTEND_PORT || 5273),
      proxy: {
        '/api': { target: 'http://127.0.0.1:' + backendPort, changeOrigin: true },
      },
    },
  };
});
