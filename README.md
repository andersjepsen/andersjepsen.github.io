# andersjepsen.com

Personal page. Plain HTML/CSS/JS, no build step. Served by GitHub Pages from the root of `main`; pushing to `main` publishes.

- Content lives in `index.html`. Placeholders (projects) are marked with TODO comments.
- Three visitor-selectable styles (Groovy, Brick, Pixel), each with day and night. Styles are `[data-style]` blocks in `style.css`.
- The portrait is filtered in the browser per style (`script.js`); `assets/photo.jpg` is the original and the no-JS fallback.
- `CNAME` keeps the custom domain.
