# soundThing

A playable multilooper built around a spatial canvas of independently playable sound things.

**Current state** — prototype candidate 0.34.0 calculates a loop's Original BPM from the selected region and its beat count.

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
- Scroll on the waveform to zoom around the pointer. Middle-drag the zoomed waveform to pan, or use Shift-scroll or the bar under the time range. **Zoom to selection** fits the selected region, **Full** fits the entire source while keeping the selection, and **↕** makes the waveform taller.
- Play the selected region in One-Shot or Loop mode.
- Use **Fade In** and **Fade Out** beside Start and End to soften the edges of the selected audio. The waveform shades the fade lengths. Drag a knob up to increase it or use the arrow keys for 5 ms steps. Changes apply when you release the knob. Set a fade to 0 ms to turn it off.
- Drag from the bottom edge of a selected region or slice to copy it to the canvas, another card, or a drum pad. The copy carries its fades. When appended to another sample, the fades stay with that clip.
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
3. Click or tap the instrument's piano keys to play it directly. You can also use computer keys `A W S E D F T G Y H U J K` for C4 through C5, or choose **Enable MIDI** and select a connected keyboard.

**Root note** is marked on the keyboard strip. The **Pitch** knob transposes the instrument in semitones and saves with the card. A MIDI pitch wheel adds up to two semitones of bend. **Hold** offers Play through, Gate, or Loop held. Gate releases the note when you let go of the key. **Envelope & velocity** opens the level-shaping controls.

SoundThing reconnects MIDI automatically when the browser has saved permission for this site. A click in the app may be needed to start browser audio after reload.

## Sync a loop to master tempo

1. Set **BPM** in the toolbar and choose **Loop** on the sample card.
2. Open **Tempo**, enter the original BPM or use **Tap**, then choose **Repitch**.
3. Under **Start**, pick **Now**, **Beat**, or **Bar**, then press **Play**. Trim rhythmic regions to whole beats for consistent repeats.

Repitch changes the loop's speed and pitch together. The card shows its original tempo, sync state and effective tempo.

If you know how many beats a loop contains, select the region and enter its **Region length** under **Tempo**. Choose **Beats** or **Bars (4/4)**, then press **Set BPM** with the calculated value shown on the button. A four-beat selection lasting 2.4 seconds sets **Original BPM** to 100. Applying the value behaves like editing Original BPM directly.

To set one loop's speed manually, give it an **Original BPM** and leave **Sync** set to **Off**. Use the card's **BPM** knob or type an exact playback BPM. The knob applies on release and the field applies when you press Enter or leave it. Changing a running loop's BPM keeps its position and changes its pitch along with its speed.

Turn **Beat Offset** up to move a loop later or down to move it earlier by up to half a beat. Hold **Ctrl** while dragging for finer adjustments. The offset applies on release and leaves the playback BPM in place. Double-click the knob or press **0** while it is focused to reset it. Beat Offset works on independent and master-synced loops with an Original BPM and saves with the card.

To align two playing loops at the same BPM, open **Tempo** on the loop you want to move. Choose the other loop under **Beat reference** and press **Align Beats**. SoundThing uses the start of each trimmed region as its first beat and updates the target's **Beat Offset** in one step. The adjustment saves with the card, and the reference stays independent. Use loops trimmed to whole beats to keep their beats aligned across repeats.

For an ongoing link, set **Sync** to **Off** on the follower and start both loops. Open its **Tempo** controls, choose a **Beat reference**, and press **Link Sync**. The follower takes the reference's BPM and tracks changes to its beat timing. It keeps playing at the last BPM while the reference is paused, then realigns when the reference resumes. **Unlink** keeps the follower at its current BPM. Each card can belong to one pair, and projects save the link. Trim both loops to whole beats for consistent repeats.

## Turn a loop into drum pads

1. Select a region on a sample card and choose **Create drum rack**. SoundThing places detected hits on pads in a new card.
2. Set the bank count with **Banks** and switch between groups of 16 pads. Slicing opens more banks when needed. Racks support six banks. Select or arm the rack for keyboard or MIDI playback. The first 92 pads use MIDI notes 36–127, and pads 93–96 use MIDI notes 32–35.
3. Click inside a slice to select its full range. Drag its flag at the top to move the boundary, including the first flag. Double-click the waveform to add a marker. If the last bank is full, adding a slice opens space in another bank. Open **Slices & pads** for beat and equal slicing, pad volume and **Mute group**. Pads in the same mute group stop each other, useful for an open and closed hi-hat.
4. Set the rack's **Default** to **Trigger** for full-slice playback or **Gate** to release when you lift the key or pad. Open **Pad sound** to override that mode for one pad and edit its fades, pitch and ADSR. Drop an audio file or a selected waveform region onto any pad to load or replace its sound.
4. Drop an audio file or a card’s **Drag audio** handle onto a pad. **Clear sound** removes the dropped audio and restores the underlying slice if there is one.

## Make, combine and record sounds

- **New card** starts blank. Drop in audio or open **Generate sound** to choose sine, triangle, square, sawtooth, white noise, pink noise, brown noise, or **Draw**. **Create sample** turns the result into playable audio.
- Select part of a waveform and use **Zoom to selection** to focus on it. Use **Drag audio** to copy the selection onto a blank card or the canvas. Drop it onto a sample card to append it. Open the card’s clip list to reorder or remove clips. The card plays the clips in sequence.
- Open **Silence** and choose **Silence selection** to quiet the selected audio while keeping the timing. On a loaded drum pad, **Silence pad** quiets just that pad.
- **Add a gap** inserts silence at a time, before or after the selection, or between clips. The resulting sample or instrument plays its full length, including the new gap. **Keep selection** trims the card to the selected audio.
- **Reverse** flips the audio on a sample or instrument and moves the selection with it. Open a drum pad's sound panel and use **Reverse pad** to flip that pad. Audio edits support Undo.
- Open **Record** and choose **SoundThing** to capture the app’s mix while you play. Choose **Microphone / audio input** for a connected input or **Shared audio** for a source offered by your browser. Those two modes can also include the SoundThing mix. **Stop recording** adds a playable card.
- The toolbar and recording cards show a red indicator, elapsed time, and a live waveform as soon as capture starts. Fixed loops and layers also show progress through the take.

## Record a live loop

1. Choose **New card**, then open **Record loop**.
2. Select **SoundThing mix** to capture what is playing, or **Mic / audio input** to record a new part while the current loops keep playing.
3. Choose **Manual**, click **Start loop recording**, and finish with **Stop and loop**. For a synced take, choose **1**, **2**, **4**, or **8 bars** and click **Arm loop**. Recording starts on the next bar and finishes automatically.

The same card begins looping as soon as SoundThing prepares the take. **Cancel take** leaves it blank. Undo restores the blank card after a successful recording. Fixed takes follow the master clock. You can save both kinds of recorded loop like any other sound card.

For hands-free recording, open **MIDI Learn** inside **Record loop** and learn **Record** with a MIDI key, pad, or momentary CC button. In **Manual**, press once to start and again while recording to finish the loop. With a fixed bar count, press once to arm the take. SoundThing starts at the next bar and finishes automatically.

Once the take starts looping, the same button becomes **Overdub**. Each press arms one pass at the next loop boundary. A mic take keeps **Mic / audio input** as its overdub source. A mix take defaults to **Other cards**. You can change it in **Record from**. Saved projects keep the binding, and undoing the first take restores the blank card's recording setup.

## Overdub a loop

1. Set a sample card to **Loop** and play it. Under **Record from**, choose a named sample, instrument, or drum rack to record just that card. **Other cards** captures the rest of the canvas together. **Mic / audio input** records a connected input.
2. Click **Add layer**. The card shows when it is armed, when it is recording one loop, and when the layer is added. Card inputs capture audio before filter routing. Deleting the selected input card during the take cancels it.
3. The loop shows how many layers you added. Click **Undo last layer** to remove the latest layer while the loop keeps playing. Repeat to step back through earlier layers. The toolbar undo and redo can also reverse those edits in the current session.

Saved projects keep the overdub history in archive format 7 or newer.

## Control a loop with MIDI

1. Set a sample card to **Loop**, open **MIDI Learn**, and enable MIDI if prompted.
2. Click **Learn** beside **Play / Stop**, **Overdub**, or **Undo overdub**, then send a MIDI note or press a momentary MIDI CC button. Click **Clear** to remove a binding.
3. Use the mapped controls from the selected MIDI input. **Overdub** uses the card's **Record from** choice. Unmapped notes still reach the instrument or drum rack. The toolbar's MIDI channel filter applies to performance notes. Each loop mapping listens on its learned channel.

Mappings and the chosen overdub input are saved with the project in archive format 8 or newer.

## Route sound through a filter

1. Choose **Add filter**. Drag a wire from the right edge of a sound card to the left edge of the filter, or choose the filter from the **Output** menu on the sound card.
2. Choose low-pass, high-pass, or band-pass. Adjust **Cutoff** and **Resonance** while the sound plays. Use **Bypass** to hear the dry signal.
3. Choose **Master** in the **Output** menu to remove the route. Several cards can feed the same filter. Each filter sends its output to the master.

The **Master** meter in the footer shows the peak level. **Clip** lights when the signal reaches 0 dBFS and stays lit until you click it. If it lights again, lower the levels of sounds contributing to the overload.

## Project files and browser storage

A `.soundthing` file is a ZIP-based project archive containing a versioned JSON manifest, the workspace layout and sound-thing sampler settings, and the audio assets used by the project. It is self-contained: moving the project file to another device does not require the original audio files or the browser's existing database.

Saving also keeps a local IndexedDB copy for the same browser profile and site origin. When you open another project, SoundThing asks before replacing unsaved changes and keeps the previous canvas in one recovery slot. **Restore previous workspace** swaps the two workspaces, even after a reload.

Identical audio bytes share one stored copy. Each sound card keeps its own name, region, playback settings and position. If an older workspace refers to audio that was moved before SoundThing made a managed copy, first return those files to their original locations.

**Save and clean unused audio** downloads a project and asks before removing browser-stored audio that neither workspace nor the open undo history uses. Stop playing and paused sounds, and close other SoundThing tabs before cleaning.

**Protect browser storage** asks the browser to keep the local copy. Clearing site data can still remove both workspace slots. Keep the downloaded `.soundthing` file somewhere safe.

Sample-only projects without tempo settings use archive version 1. Instruments require version 2, tempo settings version 3, and drum racks version 4. Blank cards, combined regions, and racks with a custom pad count or dropped sounds use version 5 and open in SoundThing 0.14.0 or later. Projects with filter cards use version 6 and open in SoundThing 0.15.0 or later.

## Project documentation

- [Maintenance guide](./docs/MAINTENANCE.md) — current code map, implementation state, persistence details, known limitations and next steps.
- [Design document](./Design-v0.1.0.md) — product vision, principles and longer-term direction.
- [Build specification](./build-spec.md) — proposed milestones and acceptance criteria.
- [Technical decisions](./docs/decisions.md) — voice engine comparison and measurements.
