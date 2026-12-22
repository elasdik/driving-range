// Optical data for the fair-weather cloud layer. Reuse the detailed Poly Haven
// Kloofendal panorama already packed by bake_skies.py. No new source download.
// PLAYWRIGHT=<module> node tools/bake_clouds.cjs
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const fs = require('node:fs'), path = require('node:path');
const data = path.resolve(__dirname, '../js/data');
const src = fs.readFileSync(path.join(data, 'sky-afternoon-hd.js'), 'utf8');
const map = JSON.parse(src.slice(src.indexOf('{'), src.lastIndexOf('}') + 1));

(async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    const p = await browser.newPage();
    const uri = await p.evaluate(async ({ img, rows, sunU, sunEl }) => {
      const image = new Image();
      image.src = img;
      await image.decode();
      // Preserve angular resolution. The narrow band fits a single phone
      // texture. Above it we use the original high-altitude panorama.
      const w = 4096, h = 448, low = 8, deg = 360 / w;
      const ctx = new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true });
      const scale = image.width / w;
      ctx.drawImage(image, 0, image.height * (90 - low) / (180 * rows) - h * scale,
        image.width, h * scale, 0, 0, w, h);
      const pixels = ctx.getImageData(0, 0, w, h), buf = pixels.data;
      const clamp = x => Math.max(0, Math.min(1, x));
      const smooth = (a, b, x) => { const u = clamp((x - a) / (b - a)); return u * u * (3 - 2 * u); };
      for (let x = 0; x < w; x++) {
        const az = (x / w - sunU) * 360, glare = Math.exp(-.00054 * az * az);
        for (let y = 0; y < h; y++) {
          const i = (x + y * w) * 4, el = low + (h - y - .5) * deg;
          const red = buf[i], blue = buf[i + 2], high = smooth(8, 23, el);
          // Blue air is more saturated overhead, less so near the horizon
          // and sun. Remove the solar disc so it cannot travel with the wind.
          const air = 29 + 17 * high - glare * (9 - high * 4);
          const cover = 1 - smooth(.29, .93, (blue - red) / air);
          const mask = cover * smooth(9, 20, Math.hypot(az * .74, el - sunEl));
          // Normalize daylight across azimuth and elevation. Store irradiance
          // premultiplied by cover so thin edges filter without a dark halo.
          const light = clamp((red - 136 + high * 16 - glare * 31) / 81);
          buf[i] = buf[i + 2] = mask * 255;
          buf[i + 1] = mask * light * 255;
        }
      }
      ctx.putImageData(pixels, 0, 0);
      const blob = await ctx.canvas.convertToBlob({ type: 'image/webp', quality: .90 });
      return new Promise((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => resolve(r.result);
        r.onerror = reject;
        r.readAsDataURL(blob);
      });
    }, map);
    if (!uri.startsWith('data:image/webp;')) throw Error('WebP encoding unavailable');
    fs.writeFileSync(path.join(data, 'sky-cumulus.js'), 'SKIES["cumulus"]={"img":"' + uri + '"};\n');
    console.log('Cloud field', Math.round(uri.length / 1024), 'KiB');
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
