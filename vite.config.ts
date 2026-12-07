import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// base './' so the build works on GitHub Pages under any repo name (routing uses the URL hash)
export default defineConfig({
  plugins: [react()],
  base: './',
});
