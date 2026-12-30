# Security

Please report a weakness privately with GitHub's "Report a vulnerability" button on the Security tab, not in a public issue. Describe what you did and what happened. This is a spare-time project, so an answer can take a few days.

What matters most here:

- anything that lets a page read or change someone's trade journal. The journal code is the only key to a journal; it must never reach the CoinGlass page or a log
- running foreign code through the site: `public/eklenti/app.js` runs inside CoinGlass for everyone who installed the extension by hand
- secrets that reach the browser or the repository

The project holds no passwords, exchange keys or money. Only the current version on `main` is maintained.
