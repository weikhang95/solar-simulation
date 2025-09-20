Extract Pages 14–15 as Images (for Ground/Footprints)

Option A — macOS Preview (no installs)
- Open the PDF in Preview
- Show thumbnails (View > Thumbnails)
- Select pages 14–15, then File > Export Selected Images…
- Format: PNG, Resolution: 300 dpi
- Save as: `public/site/vis-p14.png`, `public/site/vis-p15.png`

Option B — Adobe Acrobat / Reader
- Tools > Export PDF > Image > PNG, pick pages 14–15

Option C — Ghostscript (CLI)
- Install Ghostscript
- Run: `gs -sDEVICE=pngalpha -o public/site/vis-p%02d.png -r300 -dFirstPage=14 -dLastPage=15 "ViResidence @ Savantia Valley - 0925.pdf"`

Use in the app
- Set `textureUrl` in `src/help/siteConfig.js` to the exported image (e.g., `'./site/vis-p14.png'`)
- Adjust `radiusMeters` to match your scale in meters
- Use the “北向旋转” slider to align to the compass; copy the value back to `northRotationDeg` in `siteConfig` when finalized

Next (optional)
- Provide measured footprints from the plan (in meters) and we’ll encode them as polygon footprints for each block
- If the podium is also L-shaped, we can convert it to polygon too
