import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const SOURCE_HTML = path.join(ROOT, 'index.source.html');
const OUT_HTML = path.join(ROOT, 'index.html');

// Preserve original index.html as index.source.html on first run
if (!fs.existsSync(SOURCE_HTML)) {
  const current = fs.readFileSync(OUT_HTML, 'utf8');
  if (current.includes('__AGRISETTLEX_STANDALONE__')) {
    throw new Error('index.html is already bundled and index.source.html is missing.');
  }
  fs.writeFileSync(SOURCE_HTML, current, 'utf8');
}

function toBase64DataUri(relPath, mime) {
  const buf = fs.readFileSync(path.join(ROOT, relPath));
  return `data:${mime};base64,${buf.toString('base64')}`;
}

function toSvgDataUri(relPath) {
  const raw = fs.readFileSync(path.join(ROOT, relPath), 'utf8').trim();
  const compact = raw.replace(/\s+/g, ' ').replace(/> </g, '><');
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(compact)}`;
}

function escapeInlineScript(js) {
  return js.replace(/<\/script/gi, '<\\/script');
}

function escapeInlineStyle(css) {
  return css.replace(/<\/style/gi, '<\\/style');
}

// 1. Load & deduplicate all local visual assets
const rasterAssets = {
  mist: toBase64DataUri('src/assets/images/aesthetic_botanical_mist_1795778468269.jpg', 'image/jpeg'),
  logo: toBase64DataUri('src/assets/images/agrisettlex-logo.png', 'image/png'),
  canopy: toBase64DataUri('src/assets/images/botanical_canopy_glow_1795777975758.jpg', 'image/jpeg'),
  showcase: toBase64DataUri('src/assets/images/showcase_harvest_botanical_1795777975088.jpg', 'image/jpeg'),
  about: toBase64DataUri('src/assets/images/about_botanical_detail_1795777974778.jpg', 'image/jpeg'),
  hero: toBase64DataUri('src/assets/images/hero_botanical_backdrop_1795777974482.jpg', 'image/jpeg'),
};

const svgAssets = {
  farmerAvatar: toSvgDataUri('src/assets/images/farmer-avatar.svg'),
  harvestIllus: toSvgDataUri('src/assets/images/workspace/harvest-illustration.svg'),
  invoiceIllus: toSvgDataUri('src/assets/images/workspace/invoice-illustration.svg'),
  weatherIllus: toSvgDataUri('src/assets/images/workspace/weather-illustration.svg'),
};

// 2. Transform CSS: inline SVGs + replace external Unsplash/Pexels URLs with local CSS vars
let css = fs.readFileSync(path.join(ROOT, 'src/styles.css'), 'utf8');

// Offline-safe refined font stacks (no Google Fonts network requests)
css = css.replace(
  /--font-display:\s*[^;]+;/,
  "--font-display: 'Cormorant Garamond', 'Iowan Old Style', 'Palatino Linotype', 'Book Antiqua', Georgia, serif;"
);
css = css.replace(
  /--font-sans:\s*[^;]+;/,
  "--font-sans: 'Plus Jakarta Sans', 'Avenir Next', 'Segoe UI', -apple-system, BlinkMacSystemFont, Roboto, Helvetica, Arial, sans-serif;"
);

// Replace local SVG asset paths with inline data URIs
css = css
  .replace(/url\(['"]?\.\/assets\/images\/farmer-avatar\.svg['"]?\)/g, `url("${svgAssets.farmerAvatar}")`)
  .replace(/url\(['"]?\.\/assets\/images\/workspace\/harvest-illustration\.svg['"]?\)/g, `url("${svgAssets.harvestIllus}")`)
  .replace(/url\(['"]?\.\/assets\/images\/workspace\/invoice-illustration\.svg['"]?\)/g, `url("${svgAssets.invoiceIllus}")`)
  .replace(/url\(['"]?\.\/assets\/images\/workspace\/weather-illustration\.svg['"]?\)/g, `url("${svgAssets.weatherIllus}")`);

// Replace ALL external Unsplash/Pexels URLs with CSS custom properties referencing our embedded local images
const extMap = [
  ['https://images.unsplash.com/photo-1768729340353-736209de6151?auto=format&fit=crop&w=1000&q=82', 'var(--local-img-showcase)'],
  ['https://images.pexels.com/photos/32851822/pexels-photo-32851822/free-photo-of-vast-grain-warehouse-with-workers-sorting-corn.jpeg?auto=compress&cs=tinysrgb&w=1000', 'var(--local-img-about)'],
  ['https://images.unsplash.com/photo-1774013607215-9f21488e9a19?auto=format&fit=crop&w=1000&q=82', 'var(--local-img-hero)'],
  ['https://images.unsplash.com/photo-1758158510987-31e68b463a8a?auto=format&fit=crop&w=1000&q=82', 'var(--local-img-canopy)'],
  ['https://images.unsplash.com/photo-1767423802472-f5fd07dfdb10?auto=format&fit=crop&w=1000&q=82', 'var(--local-img-mist)'],
  ['https://images.unsplash.com/photo-1788282738093-d700fa357901?auto=format&fit=crop&w=1000&q=82', 'var(--local-img-canopy)'],
  ['https://images.unsplash.com/photo-1735825764485-93a381fd5779?auto=format&fit=crop&w=1000&q=82', 'var(--local-img-about)'],
];

for (const [remoteUrl, localVar] of extMap) {
  css = css.split(`url("${remoteUrl}")`).join(localVar);
  css = css.split(`url('${remoteUrl}')`).join(localVar);
  css = css.split(`url(${remoteUrl})`).join(localVar);
}

// Verify no external URLs remain in CSS
const remainingCssUrls = css.match(/https?:\/\/[^\s'")]+/g);
if (remainingCssUrls) {
  throw new Error(`Unexpected external URLs remaining in CSS: ${remainingCssUrls.join(', ')}`);
}

// 3. Transform HTML template
let html = fs.readFileSync(SOURCE_HTML, 'utf8');

// Add standalone marker & favicon (inline SVG logo icon so browser tab has crisp branding offline)
const faviconSvg = encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><rect width="48" height="48" rx="12" fill="#17271d"/><path d="M24 8C16.2 15.6 14.4 26.8 20.4 36.4C22 38.8 24 41 24 41C24 41 26 38.8 27.6 36.4C33.6 26.8 31.8 15.6 24 8Z" stroke="#dae4c6" stroke-width="2.2" fill="none" stroke-linejoin="round"/><path d="M24 41V17M24 30C18.4 28.2 13.6 24 11 18.5C16.4 18.5 20.8 21 24 25.5M24 30C29.6 28.2 34.4 24 37 18.5C31.6 18.5 27.2 21 24 25.5" stroke="#c5d2ad" stroke-width="2" fill="none" stroke-linecap="round"/></svg>'
);

// Remove external Google Fonts preconnect & stylesheet tags
html = html.replace(/<link\s+rel="preconnect"[^>]*fonts\.(?:googleapis|gstatic)\.com[^>]*\/?>\s*/gi, '');
html = html.replace(/<link\s+href="https:\/\/fonts\.googleapis\.com[^>]*rel="stylesheet"\s*\/?>\s*/gi, '');
html = html.replace(/<link[^>]*href="https:\/\/fonts\.googleapis\.com[^>]*>\s*/gi, '');

// Replace external stylesheet link with inline <style> + inline favicon
html = html.replace(
  /<link\s+rel="stylesheet"\s+href="\.\/src\/styles\.css"\s*\/?>/i,
  `<link rel="icon" type="image/svg+xml" href="data:image/svg+xml;charset=utf-8,${faviconSvg}" />\n    <meta name="x-agrisettlex-mode" content="__AGRISETTLEX_STANDALONE__" />\n    <style>\n${escapeInlineStyle(css)}\n    </style>`
);

// Update local img tags to use deduplicated data-inline-img keys (single-copy base64 payload!)
const imgTagReplacements = [
  ['./src/assets/images/aesthetic_botanical_mist_1795778468269.jpg', 'mist'],
  ['./src/assets/images/agrisettlex-logo.png', 'logo'],
  ['./src/assets/images/botanical_canopy_glow_1795777975758.jpg', 'canopy'],
  ['./src/assets/images/showcase_harvest_botanical_1795777975088.jpg', 'showcase'],
  ['./src/assets/images/about_botanical_detail_1795777974778.jpg', 'about'],
  ['./src/assets/images/hero_botanical_backdrop_1795777974482.jpg', 'hero'],
];

for (const [srcPath, key] of imgTagReplacements) {
  const escaped = srcPath.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  html = html.replace(
    new RegExp(`src="${escaped}"`, 'g'),
    `src="" data-inline-img="${key}"`
  );
}

// Clarify auth demo box text for offline file:// standalone execution (minimal text update, design unchanged)
html = html.replace(
  /Authenticates via backend JWT API against persistent Cloud SQL \(PostgreSQL\) with LOCAL BLOCKCHAIN DEMO \(Hardhat Local EVM · Chain ID 31337\) active\./,
  'Runs 100% locally in your browser with persistent localStorage and simulated Hardhat Local EVM (Chain ID 31337) — no server, npm, or internet required.'
);
html = html.replace(
  /Use a Quick Demo button on the left \(password: Demo@12345\) or register a new stakeholder account\./,
  'Use any Quick Demo button on the left (password: Demo@12345) or register a new account saved in browser localStorage.'
);
// Ensure no external script tags remain, and inline all scripts in exact execution order
const scriptTagsBlock = [
  /<script\s+type="module"\s+src="\.\/src\/lib\/firebase-auth-bridge\.ts"><\/script>\s*/i,
  /<script\s+defer\s+src="\.\/src\/api-client\.js"><\/script>\s*/i,
  /<script\s+defer\s+src="\.\/src\/data\.js"><\/script>\s*/i,
  /<script\s+defer\s+src="\.\/src\/workspace\.js"><\/script>\s*/i,
  /<script\s+defer\s+src="\.\/src\/app\.js"><\/script>\s*/i,
];
for (const re of scriptTagsBlock) {
  html = html.replace(re, '');
}

// Load source JS bundles
const offlineApiJs = fs.readFileSync(path.join(ROOT, 'src/offline-api.js'), 'utf8');
const dataJs = fs.readFileSync(path.join(ROOT, 'src/data.js'), 'utf8');
let workspaceJs = fs.readFileSync(path.join(ROOT, 'src/workspace.js'), 'utf8');
const appJs = fs.readFileSync(path.join(ROOT, 'src/app.js'), 'utf8');

// Replace "Cloud SQL (PostgreSQL)" status notes in workspace.js copy with accurate localStorage note
// while preserving ALL functionality, UI layout, CSS classes, badges, and buttons.
workspaceJs = workspaceJs
  .replace(/Application records persist in Cloud SQL \(PostgreSQL\)/g, 'Application records persist locally in browser localStorage')
  .replace(/Cloud SQL: /g, 'Local DB: ')
  .replace(/Persistent Cloud SQL/g, 'Persistent Local DB')
  .replace(/Cloud SQL DB/g, 'Local DB')
  .replace(/in Cloud SQL/g, 'in local storage')
  .replace(/Cloud SQL/g, 'local storage');

// Deduplicated asset bootstrapper (runs synchronously before app scripts)
const assetBootstrapJs = `(() => {
  'use strict';
  const ASSETS = ${JSON.stringify(rasterAssets)};
  const rootStyle = document.documentElement.style;
  rootStyle.setProperty('--local-img-mist', 'url("' + ASSETS.mist + '")');
  rootStyle.setProperty('--local-img-canopy', 'url("' + ASSETS.canopy + '")');
  rootStyle.setProperty('--local-img-showcase', 'url("' + ASSETS.showcase + '")');
  rootStyle.setProperty('--local-img-about', 'url("' + ASSETS.about + '")');
  rootStyle.setProperty('--local-img-hero', 'url("' + ASSETS.hero + '")');
  function applyInlineImages() {
    const imgs = document.querySelectorAll('img[data-inline-img]');
    for (let i = 0; i < imgs.length; i += 1) {
      const el = imgs[i];
      const key = el.getAttribute('data-inline-img');
      if (key && ASSETS[key]) {
        el.src = ASSETS[key];
      }
    }
  }
  applyInlineImages();
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', applyInlineImages);
  }
})();`;

const combinedScripts = `
    <script>
${escapeInlineScript(assetBootstrapJs)}
    </script>
    <script>
${escapeInlineScript(offlineApiJs)}
    </script>
    <script>
${escapeInlineScript(dataJs)}
    </script>
    <script>
${escapeInlineScript(workspaceJs)}
    </script>
    <script>
${escapeInlineScript(appJs)}
    </script>
`;

// Inject right before </body>
const bodyCloseIdx = html.lastIndexOf('</body>');
if (bodyCloseIdx === -1) throw new Error('Missing </body> tag in index.source.html');
html = html.slice(0, bodyCloseIdx) + combinedScripts + html.slice(bodyCloseIdx);

// Also remove referrerpolicy="no-referrer" (harmless, optional cleanup) and comment reference to src/app.js
html = html.replace(/<!-- Populated and updated by src\/app\.js -->/g, '<!-- Populated dynamically -->');

// Write final standalone index.html
fs.writeFileSync(OUT_HTML, html, 'utf8');

const sizeMB = (Buffer.byteLength(html, 'utf8') / (1024 * 1024)).toFixed(2);
console.log(`Built standalone index.html successfully (${sizeMB} MB, ${html.split('\n').length} lines).`);
