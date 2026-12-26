// 检查采集原图、标注图和卡片示意图。防止 Chrome 合成异常导致图片底部重复顶部。
import { chromium } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const manifest = JSON.parse(
  await readFile('docs/images/manual-session-v7-manifest.json', 'utf8'),
);
const browser = await chromium.launch({
  channel: process.env.MANUAL_CHROME || 'chrome',
  args: ['--disable-gpu'],
});
try {
  const page = await browser.newPage();
  const paths = manifest
    .flatMap((m) => [m.raw, m.file])
    .concat(
      ['nudge-card', 'card-examples'].map(
        (name) => 'docs/images/feishu-v7/' + name + '.png',
      ),
    );
  for (const file of paths) {
    await page.goto(pathToFileURL(resolve(file)).href);
    const err = await page.evaluate(async () => {
      const img = document.images[0];
      await img.decode();
      const w = img.naturalWidth,
        h = img.naturalHeight;
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0);
      const data = new Uint32Array(ctx.getImageData(0, 0, w, h).data.buffer);
      if (!w || !h) return 'empty';
      for (let n = 40; n <= 160; n++) {
        const end = n * w;
        if (!data.subarray(0, end).some((c) => c !== data[0])) continue;
        let i = 0;
        while (i < end && data[i] === data[(h - n) * w + i]) i++;
        if (i === end) return n + ' repeated rows';
      }
      return '';
    });
    if (err) {
      console.error(file, err);
      process.exitCode = 1;
    }
  }
  console.log('Checked ' + paths.length + ' PNGs.');
} finally {
  await browser.close();
}
