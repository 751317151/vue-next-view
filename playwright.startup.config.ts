import { defineConfig } from '@playwright/test';
import base from './playwright.config';

// Run against an already built Pages Worker: dev transforms do not represent
// the production module graph and must not satisfy this release check.
export default defineConfig({
  testDir: './tests/production',
  workers: 1,
  retries: 0,
  reporter: 'list',
  use: { ...base.use, baseURL: process.env.PLAYWRIGHT_BASE_URL || 'http://127.0.0.1:8890' },
});
