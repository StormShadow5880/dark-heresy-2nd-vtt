# Artwork picker

Click on the portrait of the dossier sheet (owner or GM): `ui/art-picker.mjs`; the arithmetic and file rules are in `rules/art-picker.mjs` (tested in `test/art-picker.test.mjs`). Not tried in a running Foundry.

- **Upload** (Foundry right "Upload files"): choose, drop or paste (Ctrl+V) a PNG / JPG / WebP up to 5 MB; cut it (drag, wheel / slider zoom), the browser shrinks it to 1024 px WebP and uploads it with `FilePicker.upload` to `dark-heresy-art/<player name>/<character>-<portrait|token>-<time>.webp`. Nothing is overwritten.
- **My pictures** (right "Browse files"): thumbnails of the own folder (`FilePicker.browse`), search, click to choose, double click to apply. The GM can switch between the folders of all players.
- **For**: portrait and token (one 3:4 picture, the token fit is set to `cover` and shows its middle), portrait only, token only (square cut).
- **Foundry file browser** stays available by the button in the dialog (its choice is taken over like a picture of the own folder). Nothing of Foundry is switched off; rights and folders are Foundry's.
- Sets `actor.img` and `prototypeToken.texture.src` (and the token of an unlinked actor). Tokens already placed on a scene are not changed (as in Foundry).
- Not possible: deleting files (Foundry has no API for it).
