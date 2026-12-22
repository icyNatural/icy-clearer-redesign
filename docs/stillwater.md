# Stillwater

Chad Hamilton’s personal homepage, staged on the preview/stillwater branch.
In this branch Vercel routes only the root URL to public/stillwater.html.
The original page remains at /horizon.html. All the other Astro pages, media
and routes are retained.

## Local preview

Run python -m http.server 4174 --directory public from the repository root.
Visit http://localhost:4174/stillwater.html to try the new homepage.
The existing Astro dev and build commands continue to work. Vercel applies
its root rewrite after the Astro build. A local Astro server will need the
explicit /stillwater.html path.

## Design and content

- The opening still life is generated artwork. The portrait, gallery, video
  and egret image come from the existing Horizon archive. The snowflake eye
  is a web-optimized version of the existing mark.
- Edit the introduction, first-person text, writing, social and contact
  links in public/stillwater.html. The contact link opens the visitor’s
  email app. There is no form service.
- The four studies are independent browser demos. The full photography
  and math projects open on their own sites. No private app access is needed.
- The main stylesheet and locally served fonts live in public/stillwater.
  The fonts directory includes the SIL Open Font License for each family.

## Interaction checks

- Click the sculpture or Play Stillwater. Play a chord using A, F and H,
  try multiple touches or drag across the pad. Switch voices. Record a
  short phrase, stop, loop it and save a WAV. Audio is synthesized locally.
  The recorder saves note gestures for up to 12 seconds, trims leading
  silence, and renders mono 16-bit PCM at 44.1 kHz. The export includes
  the release tail. Closing the dialog discards the take.
- Switch between Grid and List. Try the drum sequencer, drag the egret,
  pause the circle at 90 degrees, and step through the words.
- Browse Moments with swipe, buttons or a keyboard. Check clip playback,
  the lightbox and Escape. Verify the Dallas clock and email copy control.
- Check a narrow phone, tablet and desktop layout, and reduced motion.

## Asset review

Astro only stages reviewed files. After reviewing an edit, calculate the SHA-256
of the changed file and update its corresponding entry in tools/public-assets.json.
Keys are relative to public/. Keep the Horizon visibility controls and asset
staging integration enabled. The archive still controls the photos and video.
