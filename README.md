# Lens of Uday

A photographic archive of Gaddamunugu, India, by Udaykiran Jammula.
The static exhibition runs from the repository root on GitHub Pages. Local fonts, imagery and Three.js require no CDN. The Latest section reads the public @lensofuday Behold feed as the journal approaches the viewport and then every five minutes while the page is visible. New Instagram images and albums appear after Behold refreshes, without a GitHub commit. Instagram photos are separate from the offline archive. Tap an album to browse its photographs, zoom, swipe, or read the caption. The date and Instagram links open the original post. Static cover previews remain available when the feed fails.

## Run and verify

Use Python 3 to run `python3 -m http.server 8000 --bind 127.0.0.1` here. The committed site needs no build. For an exact project-path check, serve the parent directory and open the project's subdirectory. Offline storage needs localhost or HTTPS. Open the desired chapter and choose **Keep offline** (inside **Tools** on smaller screens) while connected. Wait for confirmation. Browser storage may be evicted and is never an archival backup.

Use Node 22 with npm for catalog work. Run `npm ci`, `npm test`, `npm run sync`, and `sha256sum --check SHA256SUMS`. Review changes before committing. The GitHub workflow performs sync on photo pushes to main, on schedule and on request. Commit the catalog and generated images with photo changes for immediate Pages deployment. Workflow commits using the default GitHub token may require a subsequent human push to trigger a Pages rebuild.

**Begin the journey** starts a self-paced five-chapter story. Use the arrows, swipe horizontally or select a chapter number. The shareable routes are `#story/storm`, `#story/green`, `#story/crossing`, `#story/gold` and `#story/night`. Select one of three previews, then expand the photograph or choose **View collection**. **Back to story** returns to that chapter. Keep the frame IDs in `coverIds` and `studies` in the corresponding collection.

The opening **Watch the film** button plays a one-minute, ten-scene essay. The paired landscape and portrait scene IDs in `initEssay` are curated independently of upload order. Keep these IDs and the chapter details available when updating the archive. Sound starts muted. Choose **Sound** during the story or in the museum to play Afterlight, an original instrumental score. The essay supports pause, replay, direct navigation, and reduced motion.

Choose the photo count in **Menu** for the full light table, or **Light table** in the archive for the current selection. The colour sequence is curated by ID in app.js. Newly added photos follow it until curated. Open a photograph and choose **Postcard** to download an attributed JPG with a palette sampled locally from the image. Native file sharing appears on supported devices.

Open **Museum** or follow `#museum/2` for the virtual exhibition. Tap a side frame, swipe, use the arrow keys or choose a chapter. Tap the central print for its photograph. **Start tour** advances every seven seconds. **Closer** changes viewing distance. The **Wall**, **Frame** and **Height** controls adjust the hanging. WebGL loads on demand, with a flat photo viewer when unavailable.

## Curate the collection

1. Place approved, public-safe photographs in `photos/other/`. Use JPG, PNG, WebP or AVIF. Check for sensitive EXIF or location data before adding files. The public files are available at original upload resolution. Store private masters separately.
2. Run sync. It assigns a permanent numeric ID, reads embedded EXIF when available and creates display copies. Duplicate content, changed originals and missing files stop the sync. Rename by moving a file without modifying its bytes. Never renumber IDs or reuse an ID. Do not delete existing records to silence errors.
3. Edit the new entry in `photos.json`. Supply a title, descriptive alt text, location and optionally story, season, verified captured date (YYYY-MM-DD), verified exif and collection. The chapter keys are storm, green, crossing, gold and night. Unassigned images stay in the full archive. IDs 2, 6, 23, 12 and 44 are the chapter covers. Original generated metadata is retained in `_archive/pre-migration.json` for review only.
4. For repeat views, give two verified images the same unique viewpoint string only when framing matches. Open the newer image to compare against its most recent predecessor. Season options and yearbook printing appear with eligible records. Select a year and choose Print yearbook to save the filtered sequence as PDF.
5. Sync twice. The second run should be unchanged. Commit the photos, catalog, SHA256SUMS and images together. Test the stable links `#photo/23` and `#collection/crossing` as well as keyboard navigation, touch, saved photos and the museum fallback.

## Preservation

After each curated release run `bash scripts/export.sh ../uday-YYYY-MM-DD.tar.gz` with a fresh filename on Linux. Record the printed checksum independently. Keep the working archive, a verified copy on separate media and one encrypted off-site copy under the photographer's control. Include private camera masters in a separate protected backup. No uploads are performed by this script.

Quarterly, verify the stored export checksum, extract into an empty directory with `tar -xzf`, run `sha256sum --check SHA256SUMS`, and serve the restored site. Check the catalog count and a selection of permanent links. Retain dated exports, annual PDFs and recovery instructions with a trusted custodian. Restore the prior complete release if a deployment fails. The pre-redesign repository revision is `61c486d1794eaf120c71cc31ead044c86b05b6c3`.

## Credits

Photography by Udaykiran Jammula. Contact [@lensofuday](https://www.instagram.com/lensofuday/) for photography usage questions. The repository license is unchanged. Bundled Three.js r160, Geist, Geist Mono and Cormorant Garamond licenses are in assets.
