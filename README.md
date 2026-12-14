# Open Church

A desktop app to run song lyrics and Bible readings on the projector during church services. Built with Tauri 2 and React. It works offline and the interface is in Brazilian Portuguese.

## Features

- **Agenda**: schedule services (name, date, time) and duplicate one to the next week.
- **Service order**: songs, Bible readings and steps (prayer, notices, sermon), each with an optional person responsible, images. Drag songs and verses in, or right-click it.
- **Paste a service order**: paste the order as text, one part per line (`Prelúdio: HNC 228`, `Leitura Bíblica: Mateus 5.37, CI/IPB Art. 14`, `Cânticos: “Grande é o Senhor”`). Hymn numbers, quoted song titles, Bible and document references become items you can project; other lines become steps.
- **Songs**: search by title, artist or a line of the lyrics. Slides are numbered `2/7`. Create, edit and delete songs in the app. Import a Holyrics export.
- **Bible**: ARA and NVI, one search field. Type a reference (`Jo 3:16-18`, `Sl 23`, `Jo 1.3-` runs to the end of the chapter) or words from the text. Shift+click selects a range. The arrows stop at the last verse of the chapter.
- **Documents**: IPB Constitution, Code of Discipline and Principles of Liturgy; Westminster Confession of Faith, Shorter and Larger Catechisms. Search by reference (`Art. 14`, `CFW 1.1`, `BC 1`) or words.
- **Projection**: white text on a black slide, one stanza or verse per slide. Opens fullscreen on the second monitor.
- **Phone remote**: control the slides from a phone on the same Wi-Fi. No internet and no app install needed.

Everything is saved locally on the computer.

## Shortcuts

Shortcuts also work while the projector window has focus.

| Key | Action |
| --- | --- |
| `→` `↓` space | Next slide |
| `←` `↑` | Previous slide |
| `B` | Black screen |
| `Esc` | End the presentation and close the projector |

## Phone remote

1. Click **Controle pelo celular** and scan the QR code.
2. The phone must be on the same network as the computer. A phone hotspot works too.

The app serves the remote page on port 7420 (up to 7424). Every request needs the token from the QR code. On macOS, allow incoming connections the first time you are asked.

## Development

Requirements: [Bun](https://bun.sh), [Rust](https://rustup.rs) and the [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/).

```bash
bun install
bun run tauri dev                  # run in development
bun run tauri build --bundles app  # build the macOS app
```

## Song and Bible data

This repository has no lyrics or Bible text. Most worship songs and Bible translations are copyrighted. The app starts with an empty library: you can create songs in the app or import your own data.

`scripts/build-data.py` generates the data files in `public/data/` (ignored by git):

```bash
python3 -I scripts/build-data.py <holyrics-export.json> <bible.sqlite> public/data
```

- **Songs**: a JSON export of the Holyrics song library.
- **Bible**: a SQLite file in the [bible-api](https://github.com/EduCintraBR/bible-api) format. Use a translation you are licensed to use.
- **More Bible versions**: the app shows a version switch when more than one file is installed (`ara.json`, `nvi.json`). Convert a JSON in the [thiagobodruk/biblia](https://github.com/thiagobodruk/biblia) format with:

  ```bash
  python3 -I scripts/convert-bible-json.py <nvi.json> public/data/nvi.json
  ```

- **Documents**: build `documents.json` from the [IPB Constitution PDF](https://www.executivaipb.com.br/site/constituicao/constituicao.pdf) and the Westminster Standards JSON files from [ipbcb-api](https://github.com/GabriellAfonso/ipbcb-api/tree/main/server/features/doctrine/migrations/data):

  ```bash
  python3 -m pip install pypdf
  python3 scripts/build-documents.py constituicao.pdf <westminster-dir> public/data/documents.json
  ```

Rebuild the app after generating the data.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE)
