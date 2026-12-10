// Renders public/email-torii.png, the torii mark used in every email's
// masthead and sign-off. Email clients (Gmail above all) strip inline SVG,
// so emails need a raster copy of components/icons.tsx's TorriIcon. Same
// path and stroke, in the hanada torii colour (--color-torii), at 3x the
// largest size an email shows it (22px) so it stays sharp on retina screens.
// Rerun with `node scripts/generate-email-torii.mjs` if the icon changes.
import sharp from "sharp";

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="66" height="66"
  fill="none" stroke="#3a6ea5" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
  <path d="M3 8h18M4 5.5h16M7 8v11M17 8v11"/>
</svg>`;

await sharp(Buffer.from(svg), { density: 72 * 3 })
  .resize(66, 66)
  .png()
  .toFile(new URL("../public/email-torii.png", import.meta.url).pathname);
