import assert from 'node:assert/strict';

export async function checkClockLayout(page, clockSelector, controlSelector) {
  const drift = await page.evaluate(async ({ clockSelector, controlSelector }) => {
    await document.fonts.ready;
    const clock = document.querySelector(clockSelector);
    const control = document.querySelector(controlSelector);
    const progress = document.querySelector('#route-progress');
    const original = clock.textContent;
    const originalProgress = progress?.textContent;
    const baseline = control.getBoundingClientRect();
    const samples = original.includes(' s') ? ['0.0 s', '11.1 s', '24.0 s']
      : original.length === 8 ? ['00:00:00', '11:11:11', '23:59:59']
      : Array.from({ length: 1440 }, (_, minute) =>
        [Math.floor(minute / 60), minute % 60].map(n => String(n).padStart(2, '0')).join(':'));
    let greatest = 0;
    try {
      for (let i = 0; i < samples.length; i++) {
        clock.textContent = samples[i];
        if (progress) progress.textContent = (i === 0 ? '0' : '888') + ' / 888 s';
        const rect = control.getBoundingClientRect();
        greatest = Math.max(greatest, Math.abs(rect.x - baseline.x), Math.abs(rect.right - baseline.right));
      }
    } finally {
      clock.textContent = original;
      if (progress) progress.textContent = originalProgress;
    }
    return greatest;
  }, { clockSelector, controlSelector });
  assert.ok(drift < 0.5, controlSelector + ' shifted by ' + drift + 'px as the clock changed');
}
