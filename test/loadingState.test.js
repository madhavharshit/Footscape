import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

test('loading layouts announce one status without focusable placeholders', async t => {
  const server = await createServer({
    server: { middlewareMode: true, hmr: false, watch: null },
    optimizeDeps: { noDiscovery: true, include: [] },
  });
  t.after(() => server.close());
  const { LoadingState } = await server.ssrLoadModule('/src/components/LoadingState.jsx');
  const layouts = [
    [undefined, 'pass-map'],
    ['profile', 'profile-stat-grid'],
    ['admin', 'admin-list'],
    ['venues', 'venue-columns'],
    ['match', 'venue-detail-hero'],
    ['list', 'skeleton-stack'],
  ];
  for (const [layout, landmark] of layouts) {
    const html = renderToStaticMarkup(createElement(LoadingState, { layout, label: 'Loading results…' }));
    assert.ok(html.includes(landmark), landmark);
    assert.equal(html.match(/role="status"/g)?.length, 1);
    assert.match(html, /role="status">.*Loading results…/);
    assert.doesNotMatch(html, /<(button|input|a)\b|tabindex=/i);
  }
});
