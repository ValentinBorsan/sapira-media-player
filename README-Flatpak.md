# Sapira Linux Distribution 1.0 — local Flatpak test build

This kit adds a separate Linux packaging path for the existing Electron app. It does not change `package.json`, `electron-builder.json`, DEB, AppImage, macOS signing or Windows Store settings. The Flatpak-specific ID is `com.sapiraplayer.Sapira` (chosen to match sapiraplayer.com); the other platform IDs are unchanged. Confirm this ID before submitting to Flathub, as it is intended to be permanent. Only x86_64 is targeted initially, consistent with the existing Linux release targets.

## Install the additions
Copy `scripts/`, `packaging/` and optionally `.github/workflows/sapira-flatpak.yml` into the Electron project root, merging existing directories. Keep the actual upstream LICENSE and package-lock.json. The two golden Linux icons are derived from Sapira Distribution 1.0. If the main Linux icon changes, regenerate these two files as well.

### Option A — build from a Mac using GitHub Actions
Commit just the additions in the main Sapira source repository, not the Homebrew tap:

```sh
git add scripts/sapira-flatpak-build.sh packaging/flatpak .github/workflows/sapira-flatpak.yml
git commit -m "Add Sapira Flatpak test build"
git push
```

Ensure all source files, package-lock.json, LICENSE, current build resources and any electron-builder hooks referenced by the project configuration are already committed. In GitHub Actions choose **Sapira Flatpak (test build) → Run workflow** on the branch containing the kit. The workflow uses an x86_64 Ubuntu 22.04 hosted runner and Node 22. This avoids trying to build an x86_64 Flatpak directly on an Apple Silicon Mac. Standard hosted runner usage is normally free for public repositories; private repository quotas apply. Ubuntu 22.04 is a transitional runner choice; migrate before its retirement. The workflow is manually triggered and uploads only a test artifact; it has no publishing permissions or production credentials. Download `sapira-flatpak-x86_64` from the successful run's Artifacts section.

### Option B — Linux x86_64 machine or VM
On a supported Debian/Ubuntu desktop (install Node 22 separately):

```sh
sudo apt update
sudo apt install flatpak flatpak-builder desktop-file-utils appstream binutils
npm ci
bash scripts/sapira-flatpak-build.sh
```

Build from a trusted checkout. Runtime, SDK and base app downloads may require several GB. The script checks the availability of the 26.08 runtime and Electron BaseApp, builds an unpacked Electron x86_64 app in a temporary directory, validates the ELF architecture and local metadata, builds a Flatpak using Zypak, exports a bundle and writes and verifies a SHA-256 checksum. The output is `release-flatpak/v<VERSION>/Sapira-Media-Player-<VERSION>-x86_64.flatpak` and `SHA256SUMS.txt`. Existing output directories are not overwritten. Use a new version for changed public binaries. This is a new format, separate from the existing DEB/AppImage. The generated checksum is not a signature.

## Install and smoke-test on a Linux desktop
Unpack the Actions artifact if needed. Open a terminal in the directory containing the bundle and its checksum:

```sh
sha256sum -c SHA256SUMS.txt
flatpak remote-add --user --if-not-exists flathub https://dl.flathub.org/repo/flathub.flatpakrepo
flatpak install --user ./Sapira-Media-Player-*-x86_64.flatpak
flatpak info --user com.sapiraplayer.Sapira
flatpak run com.sapiraplayer.Sapira
```

Run only after checking that the artifact comes from your trusted build. Install on x86_64, not on macOS or an ARM-only Linux guest. Verify golden icon, window launch, MP3/FLAC, MP4/MKV, network streams/radio if supported by the app, file picker, media-folder scan, full-screen, GPU acceleration, saved preferences, exit/restart. Confirm that the real app uses the intended desktop ID and doesn't disable Chromium sandboxing internally. No `--no-sandbox` is added by the wrapper. The first version uses X11/Xwayland, audio, DRI, networking and read-only access to the four XDG media/download folders (not all home or host). Direct writes to these folders may fail; test portal-based save/export workflows and justify or reduce these permissions before submission. Other folders may require portal support; removable media permissions are not granted yet. Do not solve errors by granting full home/host or disabling sandboxing. Settings are scoped to this Flatpak and are not automatically migrated from existing packages.

To remove the test build (preserving data):

```sh
flatpak uninstall --user com.sapiraplayer.Sapira
```

## Flathub submission — next phase, not done by this kit
The included manifest uses a local prebuilt directory, so it is intentionally NOT a Flathub submission manifest. To submit, use reviewed upstream source or immutable published sources, SHA-256-pinned dependencies, an offline npm/Electron build manifest or reviewed upstream binary distribution, complete AppStream metadata (real screenshots, release history, content rating, etc.), permission review, platform tests, current supported runtime, and the Flathub submission process. Keep source metadata upstream. No Flathub repository, token, listing or verification has been created. The future install command `flatpak install flathub com.sapiraplayer.Sapira` only works after actual acceptance/publication. Domain verification can use the Flathub token when issued. Don't publish the local-only manifest as if accepted. The existing Sapira Release Trust and R2 uploader do not yet recognize this new format/slot; do not bypass their checks or publish a catalog before adding that support.

Official references:
- https://docs.flatpak.org/en/latest/electron.html
- https://docs.flathub.org/docs/for-app-authors/requirements
- https://docs.flathub.org/docs/for-app-authors/submission
- https://docs.flathub.org/docs/for-app-authors/verification

Validation here: Bash syntax, manifest JSON, metadata XML, desktop identity and icon sizes, and workflow YAML structure. Actual Electron compilation, Flatpak builder, AppStream CLI validation, CI run, Linux graphical playback and Flathub acceptance remain untested; project source and Flatpak toolchain are not present in the test environment. If the build stops, preserve the error log and fix the specific issue rather than relaxing sandboxing.
