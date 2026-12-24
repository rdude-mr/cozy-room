import { defineConfig } from 'vite'

export default defineConfig({ base: process.env.GITHUB_ACTIONS ? '/cozyroom/' : '/', build: { target: 'es2022' } })
