# Offline accounts app
`offline/` is built, do not edit it by hand. It is the accounts page with its storage moved to the phone (IndexedDB) and a service worker. It holds no accounts data, ID numbers or private letterheads: those come from the data file the user exports from the accounts program.

Rebuild after the accounts page changes:
1. Save the live `index.html` and `img/` of the accounts page.
2. `node offline-src/build.mjs <index.html> <img dir> <node_modules>` (needs jspdf@2.5.1, xlsx@0.18.5, @fontsource/ibm-plex-sans-arabic).

`apply-online.py` puts the matching export/import panel into the accounts page. `core.js` is the three-way merge both sides share.
