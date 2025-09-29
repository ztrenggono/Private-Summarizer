# AI Summarizer (Client-Side)

A lightweight, private text summarizer that runs entirely in the browser. Paste any long-form text, pick a summary length, and instantly get a condensed version alongside highlighted source sentences—no servers or external APIs involved.

## Key Features
- **Offline first**: All processing happens locally in the browser; no data ever leaves your machine.
- **Smart sentence handling**: Adaptive sentence splitting falls back to word-chunking for punctuation-light text.
- **Hybrid scoring**: Combines TextRank-style similarity with frequency weighting to surface the most relevant sentences.
- **Multiple summary modes**: `Short`, `Medium`, and `Long` modes correspond to different compression ratios.
- **Interactive UI**: Highlights selected sentences, tracks sentence/word counts, supports copy, download, and quick clear actions.

## Getting Started
1. Clone or download this repository.
2. Open `index.html` in any modern browser (no build step required).
3. Paste or type your source text, choose a mode, and press **Summarize** (or use `Ctrl/Cmd + Enter`).

## How It Works
- `app.js` implements the summarization logic using tokenization, stopword filtering, TextRank-inspired scoring, and mode-based sentence selection.
- The UI (`index.html` + `styles.css`) is a single-page interface that wires text input, mode toggles, and result rendering.
- Example text, copy-to-clipboard, and download-to-`summary.txt` helpers make it easy to test and export results quickly.

## Customization & Development
- Adjust stopword lists, sentence thresholds, or mode ratios directly in `app.js` to tune summaries for your language or domain.
- Style tweaks can be made in `styles.css`; the layout is intentionally minimal and responsive.
- No external dependencies are required—simply edit the files and refresh your browser.

## Roadmap Ideas
- Add multilingual stopword packs and language detection.
- Persist user preferences (e.g., last-used mode) via `localStorage`.
- Provide optional import/export for `.txt` or `.md` files.

## License
MIT © Zaldi Trenggono
