# Sapira Flatpak 1.2 — native x86_64 + ARM64 builds

Update only `scripts/sapira-flatpak-build.sh` and `.github/workflows/sapira-flatpak.yml` in the main Electron repository. Keep the existing corrected AppStream XML, manifest, launcher, icons, and all other project files. Use `git diff` before committing. Do not copy the older 1.0 packaging archive over the corrected metadata.

The manual workflow now runs both native architectures on standard GitHub-hosted Ubuntu 24.04 runners. Each output is separate: `release-flatpak/v<VERSION>/<ARCH>/`, with the bundle and its own SHA256SUMS.txt. The script checks the actual runner architecture, target ELF machine, runtime availability, AppStream metadata, and bundle checksum. No upload to R2 or public repository is performed. GitHub builds the checked-out commit, not uncommitted local code; if it is still 0.1.0, use only as a test, not a public release. Review npm audit findings before public distribution.

On the ARM64 Ubuntu guest, download and unzip the `sapira-flatpak-aarch64` artifact from the successful run. In the directory containing the bundle and checksum:

```sh
sudo apt update
sudo apt install -y flatpak
flatpak remote-add --user --if-not-exists flathub https://dl.flathub.org/repo/flathub.flatpakrepo
sha256sum -c SHA256SUMS.txt
```

Only after PASS, install the exact trusted artifact using its actual filename, e.g. `flatpak install --user ./Sapira-Media-Player-0.1.0-aarch64.flatpak` for the old test version. Run `flatpak run com.sapiraplayer.Sapira`. Do not install the x86_64 artifact in this ARM guest.

This patch does not change the separate Flatpak repository publisher (still x86_64-only), the signed manifest format, or DEB/AppImage targets. Real ARM64 CI and GUI tests remain necessary. Static syntax and architecture selection tests are not real builds.
