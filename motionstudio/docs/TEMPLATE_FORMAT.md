# Adding templates

## Quick workflow (AI → code)
1. Ask an AI for the template (prompt below). Copy its whole reply.
2. Save it as `public/templates/inbox/<anything>.json` (code fences / extra sentences are fine).
3. Run `npm run templates` (or keep `node scripts/build-template-index.mjs --watch` running). Done.

The script fills what AI forgets (`lang`, `tags`, `added`, `featured`, `fps`, Tamil font + `keepCase`, festival guessed from the name), validates, then moves the file to `data/<id>.json` and rebuilds the manifest.
A bad file stays in `inbox/` with a clear error; the other templates are unaffected. Only `id` collisions, unknown categories/festivals and broken layers are rejected.

### Prompt to give the AI
```
Create a video template for my editor. Reply with ONE JSON object only.
Idea: <e.g. Tamil New Year wishes, 9:16, 30s, 6 photos, warm festive>
Canvas 1080x1920 (landscape: 1920x1080), seconds for all times.
Fields: id (a-z 0-9 _ -, e.g. tamil_new_year_ta_001), name, category, festival, width, height, duration,
requiredImages, beats[], imageLayers[], textLayers[], effects[].
category: festival|birthday|love|couple|mass|attitude|gym|cinematic|travel|trending|business
festival (only if category=festival): pongal|tamil-new-year|diwali|ayudha-pooja|vinayagar|karthigai|christmas|new-year|ramzan|independence-day|republic-day
imageLayers: {id, slot 0..requiredImages-1, start, end, keyframes}. Cover the full duration, use every slot.
Keyframe track = [{t, v, ease}], t is relative to the layer start; ease: linear|easeIn|easeOut|easeInOut|punch.
Image tracks: x,y,scale,rotation,opacity,blur. Text tracks: mx,my,scale,rot,opacity.
textLayers: {id,text,start,end,size,color,y,reveal:"chars"|"fade"}  (y≈1600 = bottom; keep text ≤12 chars/line)
effects: {type: flash|shake|rgb-split|glitch|whip|collapse|fade, trigger:"beat" or start, duration, intensity, color}
Use real Tamil text for Tamil templates.
Follow this example's structure and keyframe style exactly:
<paste data/birthday_celebration_001.json>
```

## Folder layout
```
public/templates/
  taxonomy.json          categories, festivals, languages (edit to add a new one)
  data/<id>.json         ONE file per template — file name MUST equal "id"
  thumbs/<id>.webp       optional preview image (360×480 recommended); used automatically if present
  manifest.json          GENERATED — never edit, never hand-merge
scripts/build-template-index.mjs   validates everything + regenerates manifest.json
```
Workflow: drop `<id>.json` into `data/` → `npm run templates` (runs automatically on `npm run dev` / `build`) → commit.
A bad file fails the build with a clear message instead of breaking the site.

## Template file
Everything the editor already uses (`imageLayers`, `textLayers`, `effects`, `scene`, `fonts`, `beats`, …) is unchanged.
These **listing fields** sit at the top level and are what the catalogue filters on:

| field | required | notes |
|---|---|---|
| `id` | yes | `a-z 0-9 _ -`, unique, = file name. Convention `<topic>_<lang>_<nnn>` e.g. `pongal_wishes_ta_001` |
| `name` | yes | Title shown on the card, in the template's own language |
| `category` | yes | id from `taxonomy.json` → `categories` (`festival`, `birthday`, `love`, …) |
| `festival` | if category = `festival` | id from `taxonomy.json` → `festivals`; otherwise `null` |
| `lang` | yes | `en` or `ta` (language of the text on the video) |
| `tags` | yes | search keywords — put English **and** Tamil words (`["pongal","பொங்கல்","wishes"]`) |
| `featured` | no | `true` = shown first under "Trending" / on Home |
| `added` | yes | `YYYY-MM-DD` — drives "Newest" |
| `width` `height` `duration` `fps` `requiredImages` | yes | as before (ratio and photo count shown on card come from these) |

Minimal example:
```json
{
  "id": "pongal_wishes_ta_001", "name": "பொங்கல் வாழ்த்துக்கள்",
  "category": "festival", "festival": "pongal", "lang": "ta",
  "tags": ["pongal", "பொங்கல்", "wishes"], "featured": true, "added": "2026-11-20",
  "keepCase": true, "fonts": ["700 100px \"Noto Sans Tamil\""],
  "width": 1080, "height": 1920, "duration": 30, "fps": 30, "requiredImages": 8, "beats": [],
  "imageLayers": [ … ], "textLayers": [ { "id": "t0", "text": "பொங்கல்", "font": "Noto Sans Tamil", "weight": 700, … } ], "effects": [ … ]
}
```

### Tamil rules (validated by the script)
- Every text layer containing Tamil must set `"font"` (default Impact has no Tamil glyphs). `Noto Sans Tamil` is already loaded in `global.css`; add other Google fonts the same way.
- Set `"keepCase": true`.
- Per-letter reveal (`"reveal":"chars"`) is grapheme-safe, so Tamil vowel signs are not split.

### Adding a category / festival / language
Edit `taxonomy.json` only (`id`, `label.en`, `label.ta`, `colors`). Chips and counts appear automatically; chips with 0 templates are hidden.

## Scaling
| size | storage |
|---|---|
| up to ~2,000 templates | this folder layout (manifest ≈ 300 B/template, bodies load only when opened) |
| beyond that / non-developer uploads | MongoDB: collection `templates`, same JSON as the document + `_id = id`; index `{category, festival, lang, added}` and a text index on `name`, `tags`. Expose `GET /templates?cat&fest&lang&q&dur&sort&page&size` → `{items,total,page,pages}`, `GET /templates/meta` → `{taxonomy,total,counts}`, `GET /templates/:id` → full body. Set `VITE_TEMPLATE_API=https://host/api` — no other frontend change (see `src/templates/catalog.js`). |
Keep the listing fields out of the heavy body in the list endpoint (project only the manifest fields), and keep images/thumbs in object storage/CDN, not in the DB.
