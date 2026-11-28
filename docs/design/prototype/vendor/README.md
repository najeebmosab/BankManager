# Vendored assets

Used by the design prototype only. They were downloaded as npm package archives into a temporary folder, verified against the registry integrity value, and the needed files copied here. Nothing was added to `package.json` or `package-lock.json`.

| Asset | Package | Version | Licence | Files |
|---|---|---|---|---|
| Inter variable | `@fontsource-variable/inter` | 5.3.0 | OFL-1.1 ([text](inter/LICENSE)) | latin and latin-ext woff2 |
| Lucide icons (subset) | `lucide-static` | 1.82.0 | ISC ([text](lucide/LICENSE)) | SVG paths in `../js/icons.js` |

Package integrity:

- `@fontsource-variable/inter@5.3.0`: `sha512-OupL48va4JNofb97w6NYeF9S7W/kHNKM0Er8Dem5nqi4jeOLrVJDoE8tZEpnMJmtkvNbB1EIPPwHcdkF6b1oUA==`
- `lucide-static@1.82.0`: `sha512-Xzzpfkx06hHXjXoLWOk1RWg52OhfaRcIOIK72hCbRty8Jq29WQUV4J4Z9GvjAKDoPxGf7tlcqBbJX4qrr1U8+w==`

`axe-core` 4.14.1 (MPL-2.0) was used from the temporary folder for accessibility scanning and is **not** stored in the repository. To repeat the scan, obtain it and set `AXE_PATH` to its `axe.min.js`.
