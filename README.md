# soundThing

An instrument-centered music-making environment built around a spatial canvas of independently playable sound things.

**Current state** — prototype candidate 0.14.3 adds canvas undo and redo and inserts gaps inside sounds.

## Run locally

Requirements: Node.js 20.19+ or 22.12+.

```bash
npm install
npm run dev
```

Open the local URL printed by Vite.

## Checks

```bash
npm run typecheck
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

## First prototype

- Import audio by dropping a file onto the canvas or using **Import audio**.
- Drag across the waveform to select a region, or drag its Start and End handles. Playback continues while you drag. On release it keeps its place if it falls inside the new region, or picks up from the new start.
- Scroll on the waveform to zoom around the pointer. Middle-drag the zoomed waveform to pan, or use Shift-scroll or the bar under the time range. **Region** zooms to the selection, **Full** resets the view, and **↕** makes the waveform taller.
- Play the selected region in One-Shot or Loop mode.
- Follow each playing sound on its own waveform. The playhead wraps in Loop mode and holds on Pause.
- Adjust playback rate and level per sound thing.
- Drag on empty canvas space with the left mouse button to box-select sound things; drag a selected sound thing to move the selection together.
- Middle-drag the canvas background to pan around the canvas.
- Drag cards near one another to snap their edges together. Cards make room when imported, opened or expanded.
- Use **+** to duplicate a card or **×** to delete it. You can also select cards and press Backspace.
- Use **Undo** and **Redo** in the toolbar or press Ctrl/Command+Z and Ctrl/Command+Shift+Z. Ctrl+Y also redoes an edit. History holds 200 edits for the open project. Reloading or switching projects starts a fresh history.
- Choose **Save project** to download a portable `.soundthing` project file.
- Choose **Open project** to restore a previously saved project, including its audio.

## Card names

A **sound card** is any tile on the canvas. A **sample card** plays audio, an **instrument card** plays it from notes, a **drum rack** holds pads, and a **blank card** has no audio yet. A **pad** is one slot in a drum rack and a **bank** is one group of up to 16 pads.

## Play a sample as an instrument

1. Choose **Instrument** on a sample card to create a new card from its selected region.
2. Select the instrument or use **Arm** to keep sending notes to it while you work on other cards.
3. Play the computer keys `A W S E D F T G Y H U J K` for C4 through C5, or choose **Enable MIDI** and select a connected keyboard.

Use **Root** to set which key plays the original pitch, **Voices** to set how many notes can overlap, and **Hold** to choose between playing the region once and looping until key release. **Envelope & velocity** opens the level-shaping controls.

SoundThing reconnects MIDI automatically when the browser has saved permission for this site. A click in the app may be needed to start browser audio after reload.

## Sync a loop to master tempo

1. Set **BPM** in the toolbar and choose **Loop** on the sample card.
2. Open **Tempo**, enter the original BPM or use **Tap**, then choose **Repitch**.
3. Under **Start**, pick **Now**, **Beat**, or **Bar**, then press **Play**. Trim rhythmic regions to whole beats for consistent repeats.

Repitch changes the loop's speed and pitch together. The card shows its original tempo, sync state and effective tempo.

## Turn a loop into drum pads

1. Select a region on a sample card and choose **Create drum rack**. SoundThing places detected hits on pads in a new card.
2. Set **Pads** to a count from 1 to 92. Click a bank in the pad overview to switch between groups of 16. Filled cells show where sounds are loaded. Click a pad, press its printed key, or use MIDI notes 36–127. Select or arm the rack for keyboard or MIDI playback.
3. Drag a slice marker on the waveform to move its boundary, or double-click the waveform to add a slice. Open **Slices & pads** for beat and equal slicing, pad volume and choke groups.
4. Drop an audio file or a card’s **Drag region** handle onto a pad. **Clear sound** removes the dropped audio and restores the underlying slice if there is one.

## Make, combine and record sounds

- **New card** starts blank. Drop in audio or open **Generate sound** to choose sine, triangle, square, sawtooth, white noise, pink noise, brown noise, or **Draw**. **Create sample** turns the result into playable audio.
- Select part of a waveform, then use **Drag region** to copy it onto a blank card or the canvas. Drop it onto a sample card to append it. Open the card’s region list to reorder or remove regions. The card plays them in sequence.
- Open **Insert silence** on a sample, instrument, or loaded drum pad under **Slices & pads**. Set the insertion time and gap length. A combined sample also lets you choose a join between regions. **Smooth cut** fades the audio right next to the gap to reduce clicks. The edit applies in place and can be undone.
- Open **Record** and choose **SoundThing** to capture the app’s mix while you play. Choose **Microphone / audio input** for a connected input or **Shared audio** for a source offered by your browser. Those two modes can also include the SoundThing mix. **Stop recording** adds a playable card.

## Project files and browser storage

A `.soundthing` file is a ZIP-based project archive containing a versioned JSON manifest, the workspace layout and sound-thing sampler settings, and the audio assets used by the project. It is self-contained: moving the project file to another device does not require the original audio files or the browser's existing database.

Saving also keeps a local IndexedDB copy for the same browser profile and site origin. When you open another project, SoundThing asks before replacing unsaved changes and keeps the previous canvas in one recovery slot. **Restore previous workspace** swaps the two workspaces, even after a reload.

Identical audio bytes share one stored copy. Each sound card keeps its own name, region, playback settings and position. If an older workspace refers to audio that was moved before SoundThing made a managed copy, first return those files to their original locations.

**Save and clean unused audio** downloads a project and asks before removing browser-stored audio that neither workspace nor the open undo history uses. Stop playing and paused sounds, and close other SoundThing tabs before cleaning.

**Protect browser storage** asks the browser to keep the local copy. Clearing site data can still remove both workspace slots. Keep the downloaded `.soundthing` file somewhere safe.

Sample-only projects without tempo settings use archive version 1. Instruments require version 2, tempo settings version 3, and drum racks version 4. Blank cards, combined regions, and racks with a custom pad count or dropped sounds use version 5 and open in SoundThing 0.14.0 or later.

## Project documentation

- [Maintenance guide](./docs/MAINTENANCE.md) — current code map, implementation state, persistence details, known limitations and next steps.
- [Design document](./Design-v0.1.0.md) — product vision, principles and longer-term direction.
- [Build specification](./build-spec.md) — proposed milestones and acceptance criteria.
- [Technical decisions](./docs/decisions.md) — voice engine comparison and measurements.
