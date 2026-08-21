import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { sites } from '@openai/sites-vite-plugin';

export default defineConfig({
  base: process.env.BASE_PATH || '/',
  plugins: [react(), sites()],
  server: { port: 3000 },
});
