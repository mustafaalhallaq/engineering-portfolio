# Adding and editing projects

Each project is one JSON file in `content/projects/`, named after its slug
(`content/projects/wind-tunnel-rig.json` becomes `/projects/wind-tunnel-rig/`).
Files whose names start with `_` are ignored, and `_template.json` is the starting point.

## Quickest route: the studio

1. `npm run studio`, open http://localhost:4321.
2. Under **New project**, type a slug (lowercase, hyphens) and press **Create draft**.
   The file is created from the template with `"draft": true`, so it will not be built.
3. Open **Media and files**, choose the project, give each figure a name (`cover`,
   `mesh-detail`, ...) and upload it. The studio shows the key to use, such as
   `wind-tunnel-rig/mesh-detail`.
4. Edit the JSON in **Editor** and save (Ctrl/Cmd+S works).
5. Press **Check content**, then **Preview with drafts** to see the page at
   http://localhost:3000 before it goes anywhere.
6. When you are happy, untick **Draft**, set the order with Up/Down, and tick
   **Featured** if it should appear on the home page.
7. `npm run build` and deploy `/out` as described in the README.

## The fields

| Field | What it does |
| --- | --- |
| `slug` | URL and file name. Do not change it after publishing. |
| `number` | Two-digit label shown beside the title (`"06"`). |
| `title`, `shortTitle` | Full title for the page, short title for lists. |
| `summary` | One or two sentences for the index and search. |
| `categories` | Used by the filter on `/projects/`. Reuse existing names where possible. |
| `status` | `completed`, `in development` or `planned`. |
| `featured` | Shown in the home page project list. |
| `order` | Position everywhere. Lower comes first. The project using the `flagship` layout is always the large home page feature. |
| `layout` | Character of the page header: `flagship` (dark band, large image), `drawing` (title block like a drawing sheet), `split` (image beside text), `compact` (short projects), `programme` (ongoing work without a cover). |
| `period`, `context` | When, and the course, team or organisation. |
| `cover` | A figure (see below). Optional for `programme`. |
| `myRole` | One plain sentence on what **you** did. Be exact on team projects. |
| `team`, `supervisors` | Credited on the page. |
| `tools` | Software and equipment. |
| `keyFacts` | The figures in the page header (see Evidence). |
| `sections` | The body of the case study, in order. |
| `limitations`, `nextSteps` | Shown together near the end. Always worth filling in. |
| `documents` | Reports or downloads. Without `href` they read "Available on request". With `"href": "/documents/file.pdf"` they link to a file in `public/documents`. |
| `related` | Slugs of other projects to link to. |
| `data` | Numbers for interactive widgets. |
| `draft` | `true` keeps the project out of the build. |

### Sections

```json
{
  "id": "design",
  "heading": "Design",
  "lead": "Optional larger opening sentence.",
  "body": "Paragraphs separated by a blank line.\n\n- A list item\n- Another, with maths $F = PA$",
  "facts": [{ "label": "Bore", "value": "50.33", "unit": "mm", "evidence": "reported" }],
  "figures": [{ "src": "slug/name", "alt": "...", "caption": "...", "source": "Report, p. 12, Fig. 3" }],
  "figureLayout": "grid",
  "details": [{ "title": "Derivation", "equations": [{ "tex": "F = PA" }], "body": "Notes.", "table": { "head": ["a", "b"], "rows": [["1", "2"]] } }],
  "widget": "pressure-torque",
  "tone": "inset"
}
```

- `body` supports paragraphs, `- ` lists, `**bold**`, `*italic*`, `[links](https://...)` and `$inline maths$`.
- `figureLayout`: `grid` (three columns), `pair` (two), `wide` (one large), `strip` (five small).
- `details` become expandable panels. Equations use KaTeX syntax. In JSON, backslashes are doubled: `"\\frac{a}{b}"`.
- `tone: "inset"` gives the section a slightly darker background, which helps break up long pages.

### Figures

```json
{ "src": "rc-car/cad-assembly", "alt": "What the image shows", "caption": "Short caption.",
  "source": "Machine Design Report, p. 11, Fig. 1", "credit": "Only for third-party images", "video": "rc-car/drive.mp4" }
```

`src` is the media key without an extension. Add `video` to show a video with the image as
its poster. Anything that is not your own or your team's work needs a `credit`, and should
only be used where the licence allows it.

### 3D models

Only real CAD exports, never approximations. In SolidWorks: File, Save As, STL (choose Fine or
Custom resolution, output in millimetres) or, where your version offers it, glTF/GLB. Keep files
under about 20 MB; a coarser STL looks almost identical on screen. Upload them in the studio, or
copy them to `public/media/<slug>/`, then add to a section:

```json
"models": [
  { "src": "htu-mars-rover-arm/arm-assembly.glb", "title": "arm assembly", "caption": "Arm assembly, revision C.",
    "poster": "htu-mars-rover-arm/arm-render", "units": "mm", "source": "SolidWorks 2024", "downloadable": false }
]
```

`poster` is an image key shown before the model loads (a render works well). `units` must match
the export, because STL files carry no units; the viewer prints the envelope dimensions in them.
Anything you mark `downloadable` can be saved by visitors, so leave it off for team or competition
CAD unless the team agrees.

### The home page feature

The project with `"layout": "flagship"` is the large feature on the home page. Its optional
`feature` object sets the kicker, the paragraph, three stats and the image; without it the page
uses the summary, the first three key facts and the cover. The hero text, image and the
credentials strip live in `content/site.json` (`hero` and `now`).

### Evidence

Every number in `keyFacts` and `facts` carries an `evidence` label, shown as a small mark:

- `measured`: you measured it on hardware.
- `calculated`: a hand or spreadsheet calculation.
- `simulated`: from CFD or FEA output.
- `design target`: a requirement or goal, not a result.
- `reported`: a value stated in a source document, such as a dimension.

Never label a simulated or calculated number as measured. If a result has only been checked
against itself, call it a consistency check, not a validation.

### Interactive widgets

Set `"widget"` on a section and put its numbers in the project's `data`:

| Widget | `data` it reads |
| --- | --- |
| `modal-chart` | `modes: [{ n, f, shape, img }]` |
| `harmonic-chart` | `harmonic: [{ f, stress, img }]` and `modes` |
| `gear-train` | `stages: [{ id, name, gears, rpm, omega, torqueNmm }]` (the diagram itself is drawn for this two-stage train) |
| `shaft-loading` | `shafts: { B: { length, supports, loads }, ... }` |
| `before-after` | `beforeAfter: { before: { src, label, detail }, after: {...}, source }` |
| `pressure-torque` | `bore`, `stroke` (m), `minBar`, `maxBar` |
| `timeline` | `timeline: [{ date, title, state: done or ongoing or upcoming, text }]` |
| `data-chart` | set `"chart": "key"` on the section and add `charts: { key: { title, x: { label, unit }, y: { label, unit }, series: [{ name, points: [[x, y], ...] }], bands?, refs?, evidence, caption, source } }`. Use it for any verified result table you want plotted. |

Look at the existing project files for complete examples. A new kind of widget needs a
component in `components/widgets/`, an entry in `components/Widget.tsx` and its name added
to `WidgetName` in `lib/types.ts`.

## Experience pages

Roles with their own page live in `content/experience/<slug>.json` and appear at
`/experience/<slug>/` (Khutwa keeps its own address, `/khutwa/`). Fields: `organisation`, `title`,
`period`, `order`, `kind` (professional, team or venture), `lead`, `facts` (label and value pairs),
an optional `process` (numbered steps), `sections` (heading and Markdown body), optional `figures`,
`confidentiality` (what is deliberately not shown) and `links`. Link a role in
`content/profile.json` to its page with `"link": "/experience/<slug>/"`.

For employer or client work, publish only what you have written permission for. The
`confidentiality` block is there so a reader understands why there are no drawings.

## Other content

- `content/site.json`: name, role line, intro, statement, email, LinkedIn, CV path, site URL.
- `content/profile.json`: experience, education, the exchange paragraph, awards, skills and Khutwa.
- Replace the CV from the studio, or overwrite `public/documents/Mustafa_Alhallaq_CV.pdf`
  and update `cvUpdated` in `site.json`.

## Before you publish a new project

- Run `npm run check` and fix every error.
- Read the page once in light and dark mode, and once on a phone.
- Check you have permission for every image, especially anything from an employer or team.
- Keep company drawings, client names, models and internal documents off the site
  unless you have written permission.
