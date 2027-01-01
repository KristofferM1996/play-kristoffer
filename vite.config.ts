import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  base: './', // works in a sub-folder, as on GitHub Pages
  plugins: [react()],
  test: { include: ['tests/**/*.test.{ts,tsx}'] }, // e2e has the tests in a real browser
})
