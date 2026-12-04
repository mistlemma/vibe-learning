# Bundled libraries

The pages load these from the local service (`/_vendor/…`), not from a CDN, so they still work on a slow network or when a CDN is unreachable. All files are the unmodified official builds.

| File | Library | Version | License |
|---|---|---|---|
| `marked.min.js` | [marked](https://github.com/markedjs/marked): renders Markdown to HTML | 15.0.6 | MIT (`marked.LICENSE.md`) |
| `purify.min.js` | [DOMPurify](https://github.com/cure53/DOMPurify): sanitizes the HTML and SVG the AI writes | 3.2.3 | Apache-2.0 or MPL-2.0 (`dompurify.LICENSE`) |
| `katex/` | [KaTeX](https://github.com/KaTeX/KaTeX): renders formulas (woff2 fonts only) | 0.16.11 | MIT (`katex/LICENSE`) |
