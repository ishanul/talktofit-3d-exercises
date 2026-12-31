# Be My Trainer mobile viewer

Run `npm ci` then `node mobile-viewer/build.mjs` at the root of the bemytrainer branch. Copy the generated `.build/mobile/viewer.json` and `.build/mobile/moves.json` into `mobile-version/src/features/workout/three/` in BeMyTrainer. The first file is the bundled WebView document including source licence notices. The second is an offline index of public assets. Keep the generated objects out of Git.

For close variants, record the visible difference and the guided setup in variations.json. The app displays this note above the player. Leave out incompatible movements and equipment.

The guide-to-clip map in mappings.json is explicit. Check the movement, equipment, muscle labels, clinical accuracy and illustrations before expanding it. Source shares of 0.8 or above display in coral and smaller positive shares in peach. The demo represents target muscles, not measured activation.

For offline browser checks, install the BeMyTrainer web test dependencies and run `node scripts/check-3d-viewer.cjs /path/to/.build/mobile/objects` from mobile-version. Also test both native platforms before releasing.

With SUPABASE_URL set, `node mobile-viewer/publish.mjs` verifies bytes at the public v1 URLs without writing. Initial publication additionally requires the server-only SUPABASE_SERVICE_ROLE_KEY and explicit `--publish`. It creates the exercise-3d bucket if needed, checks each immutable object, then writes the initial index. Asset objects are immutable. Use `--publish --extend` only after reviewing the additional mappings and testing their playback. This verifies every asset before replacing moves.json and rejects removals and changes to existing entries. Serialize releases to avoid concurrent index writes.

The previews directory stores two-frame WebP illustrations for manual library additions. With SUPABASE_URL set, run `node mobile-viewer/publish-previews.mjs /path/to/mobile-version/src/features/settings/manualGuides.json` to verify the published bytes against the manifest. Add --publish with the server-only key configured to upload missing objects to exercise-images. Existing images are never overwritten. This does not edit the shared exercise catalogue.
