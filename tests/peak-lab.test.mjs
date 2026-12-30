import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

const source = readFileSync(new URL('../assets/peak-lab.js', import.meta.url), 'utf8');
const forecast = runInNewContext(source + '\nforecast', {
  atob, EventTarget, HTMLElement: class {}, customElements: { define() {} }
});

test('the interactive meter reproduces the Python gist forecasts', () => {
  // Reference values from run.forecast with peak_formula_s29.
  for (const [growth, load, expected] of [
    [0.2, 25, 44.4871705151306],
    [0.5, 40, 67.23467326961375],
    [0, 25, 37.86602540378444],
    [0.6, 0, 26.71212694058958],
    [0.05, 50, 68.9617862031066]
  ]) {
    const readings = Array.from({ length: 504 }, (_, i) => {
      const day = Math.floor(i / 24), hour = i % 24;
      const active = day % 7 < 5 && hour >= 8 && hour < 18;
      return 12 + (active ? load : 0) + day * growth + Math.sin(hour * Math.PI / 12);
    });
    const { value } = forecast(readings);
    assert.ok(Math.abs(value - expected) < 1e-8, `expected ${expected}, got ${value}`);
  }
});
