import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const pages = ['/', '/c/', '/c/pointers/', '/en/linalg/determinants/', '/tools/', '/tools/c-runner/', '/tools/matrix/', '/tools/graph/', '/tools/truth-table/', '/tools/sort-vis/', '/tools/flowchart/', '/tools/drill/', '/docs/cheat-c/', '/account/', '/exercises/sum-two/'];

for (const theme of ['dark', 'light'] as const) {
  for (const path of pages) {
    test(`axe ${theme} ${path}`, async ({ page }, info) => {
      test.skip(info.project.name !== 'desktop' && theme === 'light', 'light theme checked on desktop only');
      await page.addInitScript((t) => localStorage.setItem('theme', t), theme);
      await page.goto(path);
      await page.waitForLoadState('networkidle');
      const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).exclude('.katex-mathml').analyze();
      const serious = r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
      expect(serious.map((v) => `${v.id}: ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`)).toEqual([]);
    });
  }
}
