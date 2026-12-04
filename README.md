# xiuhengwu.github.io

Persönlicher Blog auf Basis von **Eleventy (11ty)** (`eleventy-base-blog`).

## Ordnerstruktur

```text
├── content/
│   ├── articles/              # Blog-Artikel (<slug>/index.md + lokale Assets)
│   ├── index.njk              # Startseite (Angepinnte Tools + Neueste Beiträge)
│   ├── articles.njk           # Beitragsübersicht mit Titelsuche
│   ├── tools.njk              # Tool-Übersicht (aus pages/ generiert)
│   ├── about.md               # Über-Seite
│   └── 404.md                 # 404-Seite inkl. Legacy-Weiterleitungen
├── pages/                     # Eigenständige HTML/JS-Tools (<slug>/index.html)
├── _includes/                 # Eleventy-Layouts (base.njk, post.njk, postslist.njk)
├── _data/
│   ├── metadata.js            # Blog-Metadaten (Titel, URL, Autor)
│   ├── tools.js               # Liest pages/ + toolsMeta.json ein
│   └── toolsMeta.json         # Tool-Metadaten (title, date, description, pinned)
├── _config/filters.js         # Nunjucks-/Eleventy-Filter
├── css/index.css              # Globales Stylesheet
├── scripts/
│   ├── minify.mjs             # Minifizierung, Obfuskation, Medien- & Thumbnail-Pipeline
│   ├── generate-pdfs.mjs      # PDF-Erzeugung inkl. SHA-256-Cache & Ghostscript-Kompression
│   └── check-metadata.mjs     # Interaktive Abfrage fehlender Artikel-/Tool-Metadaten
└── _site/                     # Build-Ausgabe (wird per npm run deploy auf gh-pages gepusht)
```

## Neuen Artikel hinzufügen

1. Neuen Ordner `content/articles/<slug>/` mit `index.md` und ggf. lokalen Assets (Bilder, Audio, Video) anlegen:
   ```markdown
   ---
   title: Mein neuer Artikel
   date: 2026-12-04
   ---
   
   Inhalt in Markdown...
   ```
2. Falls `title` oder `date` fehlen, fragt `npm run build` am Ende automatisch danach.

## Neues Tool / neue Page hinzufügen

1. Eigenständiges HTML/JS-Projekt in `pages/<slug>/index.html` ablegen (ein einheitlicher Home-Button wird beim Build/Serve automatisch eingefügt).
2. `npm run build` ausführen – fehlt der Eintrag in `_data/toolsMeta.json`, werden `title`, `date`, `description` und `pinned` interaktiv abgefragt.

## Befehle

- `npm start` – Lokaler Dev-Server mit Live-Reload (auch im LAN erreichbar)
- `npm run build` – Build nach `_site/` inkl. Minifizierung, `<= 2 KB` Thumbnails, Medien-/PDF-Erzeugung & Metadaten-Check
- `npm run deploy` – Baut lokal und pusht `_site/` auf den Branch `gh-pages` für GitHub Pages
