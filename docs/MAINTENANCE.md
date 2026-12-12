---
name: Soundthing Maintenance
type: maintenance
version: 0.2.35
status: current
project_version: 0.34.0
design_document: ../Design-v0.1.0.md
build_specification: ../build-spec.md
workflow: https://github.com/KRMRGold/Meta-Modules/blob/main/workflows/Development-State-Machine-Workflow.md
workflow_adopted_version: 1.6.0
---

# Soundthing — Maintenance

This is the operational record of what is actually in the repository, what has been accepted, what remains a candidate, and where development should resume. It is not a replacement for the design document or the build specification.

- **Design document:** `Design-v0.1.0.md` — product vision, principles, initial scope and long-term design direction.
- **Build specification:** `build-spec.md` — proposed implementation milestones, architecture contracts, risks and detailed acceptance criteria.
- **This document:** current implementation map, persistence and compatibility facts, verification evidence, unresolved decisions and maintenance state.

The code and user-confirmed decisions establish what currently exists and what the project should do. The build spec guides upcoming milestones, but its proposals do not silently override later user decisions or become implemented facts.

## Current project state

| Item | Current state |
|---|---|
| Repository branch | `main` |
| Development base commit | `d08490f` |
| Maintenance audit commit | `d09837d8c8077cb12c1ce4a6a7bf6956f546553b` |
| App/package candidate | `0.34.0` |
| Last accepted baseline | `0.3.0` |
| Sampler candidate | `0.5.2` — automated M2 checks passed locally. Listening, normal use and exact hosted CI remain open. |
| Canvas candidate | `0.6.1` — automated checks passed locally. Physical-mouse feel and exact hosted CI remain open. |
| Project archive format | `soundthing-project` version `1` for samplers, `2` for instruments, `3` for tempo data, `4` for basic racks, `5` for blank cards, region lists or expanded rack data, `6` for filter cards and routing, `7` for overdub history, `8` for loop MIDI mappings and saved overdub inputs, `9` for blank-card recording settings and MIDI Record, `10` for sample fades, `11` for instrument fades, Gate, per-pad sound settings, or a moved first slice, `12` for instrument pitch, rack defaults and six full banks, `13` for nonzero beat offsets, and `14` for loop sync links |
| Current automated checks | TypeScript, Vitest, Vite production build and Playwright |
| Behavioral test evidence | See [the latest test record](TEST_RECORD.md) |
| CI for 0.5.1 | PASS — [Build run 47268944211](https://github.com/KRMRGold/soundThing/actions/runs/47268944211), exact commit `d08490f` |
| CI for maintenance audit | PASS — workflow run [#54](https://github.com/KRMRGold/soundThing/actions/runs/43149850894), exact documentation commit `d09837d` |
| Browser/runtime acceptance | User-run checks for 0.3.0. Sampler listening and canvas acceptance remain open. |

The accepted `0.3.0` baseline has recorded successful CI typecheck/build and user-run checks for playback, simultaneous sound things, independent settings, local workspace persistence, portable project save/open, separate Chrome-profile import, managed audio after moving the original file, and shared-source duplicates. The evidence is summarized in the design document.

The 0.5.1 CI run exercised the expanded test pipeline. See the test record for the later local candidates.

## Repository map

The inspected default-branch tree contains these project files:

| Path | Responsibility |
|---|---|
| `src/main.tsx` | React application entry point; mounts `App`, global CSS and React Flow CSS |
| `src/App.tsx` | Main UI, React Flow canvas, sound-thing node component, React node state, import/export orchestration, playback callbacks and conversion between UI nodes and persisted sound things |
| `src/editHistory.ts` | Bounded history for the open project, with grouped drag edits and redo invalidation after a new edit |
| `src/cardLayout.ts` | Edge snapping, non-overlapping placement, and preserving offsets during group drags |
| `src/components/SamplerWaveform.tsx` | Waveform zoom, pan, height, region selection, handles, playback highlights and playhead |
| `src/audio/loopBuffer.ts` | Prepares a private playback buffer for sample fades or sharp loop seams |
| `src/audio/waveform.ts` | Draws signed PCM ranges or individual samples from existing decoded audio, with cached extrema for wide views |
| `src/audio/routing.ts`, `src/audio/cardMixer.ts` | Routing validation and Web Audio card outputs, including filters and bypass |
| `src/audio/masterMeter.ts`, `src/components/MasterMeter.tsx` | Stereo master sample peaks and latched clip indicator |
| `src/audio/loopCapture.ts`, `src/audio/loopCapture.worklet.js`, `src/audio/overdub.ts` | PCM capture, frame-exact fixed takes, loop overdub mixing, and stream release on cancel |
| `src/audio/engine.ts` | Decoded buffer registry, Tone.js transport for sound cards, note-voice factory, master output and disposal |
| `src/audio/noteVoices.ts` | Native Web Audio voices with pitch, region, loop, gain envelope and polyphony control |
| `src/audio/drumRack.ts`, `src/components/DrumRack.tsx` | Onset detection, slice markers and banked pads with dropped audio |
| `src/audio/sampleEditing.ts`, `src/components/EmptySound.tsx` | Waveform generation and drawing, plus offline rendering of combined regions and interior gaps |
| `src/components/RecordingControl.tsx` | Master capture and optional browser-provided input, with recorded takes imported directly as sample cards |
| `src/storage/sourceReferences.ts` | Source retention and remapping for cards, pad overrides and combined regions |
| `src/audio/tempo.ts`, `src/audio/syncedLoop.ts` | Shared phase and quantized launch math, plus native repitched loops and rate automation |
| `src/components/TempoControls.tsx` | Master and original tempo fields, tap tempo, sync mode and quantized start |
| `src/audio/useInstrumentPlayer.ts` | Routes computer keys and parsed MIDI notes to the current instrument and manages held notes |
| `src/components/CardKnob.tsx` | Rotary control used for card level, filter cutoff, and resonance. A native range input provides keyboard operation. |
| `src/audio/loopMidi.ts`, `src/components/LoopMidiControl.tsx` | Loop transport and overdub bindings for a MIDI note or momentary CC input |
| `src/audio/useMidiInput.ts`, `src/audio/midiMessages.ts` | Permission, input selection, device events, channel filtering and note-message decoding |
| `src/components/InstrumentControls.tsx` | Root note, voice count, hold mode and collapsible envelope and velocity controls |
| `src/audio/playback.ts` | Pure playback start, duration, and playhead calculations |
| `src/audio/loopBuffer.ts` | Loop seam detection and private playback buffers for regions with an abrupt wrap |
| `src/audio/testHooks.ts` | Opt-in development hook for master-signal analysis, engine snapshots and offline rendering |
| `src/storage/workspace.ts` | IndexedDB database, audio-source records, workspace records, persisted sound-thing shape and normalization |
| `src/storage/projectFile.ts` | ZIP-based `.soundthing` archive creation, manifest validation, audio asset extraction and project format version check |
| `src/styles.css` | Application, sound-thing, waveform and React Flow styling |
| `index.html` | HTML document entry point |
| `vite.config.ts` | Vite and React build configuration |
| `tsconfig.json` | TypeScript compiler configuration |
| `package.json` / `package-lock.json` | App version, scripts, dependencies, runtime requirements and locked dependency tree |
| `tests/`, `playwright.config.ts` | Unit and browser tests, deterministic audio generators and the 0.3.0 export fixture |
| `.github/workflows/build.yml` | CI locked install, typecheck, unit tests, production build and Chromium tests |
| `README.md` | User-facing project overview, local run instructions and documentation links |
| `Design-v0.1.0.md` | Product design and development path |
| `build-spec.md` | Detailed implementation roadmap and acceptance tests |
| `docs/MAINTENANCE.md` | This living maintenance document |

The [test record](TEST_RECORD.md) records the current sampler checks, M1 results and golden fixture provenance.

### Current architecture (as implemented)

- **UI/canvas:** React and React Flow. `App.tsx` owns the React Flow node state and renders each sound thing as a custom node.
- **Application state:** sound-thing data currently lives inside React Flow node data and is converted to/from `StoredSoundThing` when persisted. A distinct application-owned model layer has not yet been implemented.
- **Audio** — `engine.ts` manages decoded buffers by source ID, per-card `Tone.Player` instances and paused offsets. Instruments use the native note engine and share the decoded sources and Tone master output with sampler cards.
- **Sampler math:** the engine normalizes settings and uses the pure `planPlayback` and `playheadAt` functions for source offsets, timing and loop wraps.
- **Storage:** IndexedDB stores imported audio blobs and the current workspace. The portable project file is a ZIP archive containing `manifest.json` and referenced audio assets.
- **Canvas/audio boundary:** Sound outputs route directly to the master or through one filter. Card state owns the selected output and filter settings. React Flow edges render those routes. The Web Audio mixer connects every playback path to its card output. Filters accept multiple inputs and send the result to the master.
- **Dependency direction:** the intended long-term separation is UI → application state → audio engine. The current implementation has not completed that separation; refactor incrementally and preserve behavior and persisted data.

### Direct dependencies

The current `package.json` lists:

- Runtime: `react` 19.3.1, `react-dom` 19.3.1, `@xyflow/react` ^12.12.0, `tone` ^15.1.22, `fflate` ^0.8.2.
- Build/development: `vite` ^8.3.6, `@vitejs/plugin-react` ^6.0.1, `typescript` ^5.9.3, React type packages.
- Node.js engine: `^20.19.0 || >=22.12.0`.

No additional runtime or test framework should be introduced without a concrete milestone need.

## Implemented behavior

### Sound things and playback

- Import audio through the file picker or by dropping audio onto the canvas.
- Supported extensions in the import filter include WAV, MP3, OGG/OGA, FLAC, M4A, AAC and AIFF. Actual decoding depends on browser codec support.
- Batch imports place each card in the nearest free space as it is added.
- Each import creates a managed audio-source record with a generated ID, original file name and type, copied audio bytes, decoded duration and waveform peaks. As of 0.5.1, decoding and persistence both use a materialized blob so reopening or exporting the sound thing can survive moving the original. Older path-backed records may require the original files to be restored to their prior locations.
- A sound thing references a source and has its own canvas position and playback settings.
- Duplicating a sound thing creates a new sound-thing ID while reusing the same source ID; the duplicate starts with default rate/level/loop settings, independent of the original.
- Playback supports Play, Pause, Resume, Stop, One-Shot and Loop, plus playback rate and level.
- Sample start/end are per sound thing. Loop mode repeats the selected sample region; separate loop-in/loop-out controls were removed from the UI.
- The original imported audio is treated as immutable; region edits change playback configuration, not the stored source bytes.
- Saving downloads a portable project archive and also saves the current workspace in IndexedDB.

### Sampler interaction and playback details

- `SamplerWaveform.tsx` keeps a draft selection while dragging and commits the selected region on pointer-up.
- The waveform uses decoded samples for all channels. Wide views draw the true minimum and maximum in each column. At close zoom the display draws the sample points and the lines between them. Archived preview peaks provide a fallback if decoded audio is unavailable.
- Scroll to zoom at the pointer, then middle-drag, Shift-scroll or use the pan slider to navigate, and use Region, Full and the expand control to change the view. View position and height are per card for the session. Region handles snap their pointer positions to decoded sample frames, subject to the existing minimum region length.
- Each playing or paused sound has its own waveform playhead. It follows the source position, wraps within the selected loop, holds on Pause, and clears on Stop or One-Shot completion. Visible playheads share an animation frame and move by transform. Offscreen markers skip frame updates and catch up when they reappear.
- The Start and End range sliders update settings on each input change and expose their values in seconds to assistive technology.
- One-Shot passes the selected duration in source seconds to Tone.js, which handles the playback-rate conversion. A loop with a sharp boundary jump uses a per-voice copy of the selected region with a taper of up to 3 ms of source audio at each end. This keeps the stored source intact and requires an extra in-memory buffer for those active loops.
- Start and End handle drags leave the active region playing while the selection is drafted. On release the new region takes over with a short crossfade. The new player preserves the source position when it falls inside the updated region and starts from the new boundary otherwise. This works for one-shots, regular loops and tempo-synced loops.
- **Fade In** and **Fade Out** apply smooth volume curves to the selected sample region. They use source seconds, so a faster playback rate shortens their audible duration. If the region is shorter than the combined fades, playback and the waveform shorten both proportionally while retaining the settings. The player prepares the faded region on release of a knob drag and switches over at the current position.
- Playback-rate or loop-mode changes recreate the active player at the calculated current position. Volume changes update the existing player.

### Instruments and MIDI

- **Instrument** creates a selected card with the original source ID and region. Root note, voice count, hold mode, volume, envelope and velocity are independent per card.
- One armed card takes priority. With no arm, one selected instrument receives notes. Changing receiver clears its predecessor's voices. Disarm, active-device disconnect, window blur and page hide clear held notes.
- **Enable MIDI** requests input access on a click with SysEx disabled. The toolbar lists connected inputs, defaults to Omni and allows one-channel filtering. Computer keys cover C4–C5 and are ignored while editing fields or using modifier shortcuts. [Web MIDI API](https://www.w3.org/TR/webmidi/)
- Loop cards learn **Play / Stop**, **Overdub**, and **Undo overdub** from the selected MIDI input. Note-on triggers reserve that note on its learned channel. Momentary CC triggers fire once as the value crosses into 64–127 and rearm below 64. The performance-note channel filter remains independent. SoundThing rejects conflicting loop assignments and leaves loop MIDI bindings off of duplicated cards. [MIDI Association message summary](https://midi.org/summary-of-midi-1-0-messages)
- On reload SoundThing queries the browser's saved permission and reconnects only if it is granted. Audio resumes on an eligible page interaction. [Web Audio autoplay](https://developer.mozilla.org/en-US/docs/Web/API/Web_Audio_API/Best_practices#autoplay_policy)
- The keyboard strip marks the root note and tracks held notes from the computer keyboard or MIDI. The **Pitch** knob saves an offset of up to 24 semitones in either direction and retunes held notes. MIDI pitch bend adds up to two semitones to that offset.
- **Play through** lets the selected region finish when the player releases a key. **Gate** releases the note early if the key is lifted before the end. **Loop held** repeats the region and uses the configured envelope release on key-up.

### Master tempo and sync

- The toolbar sets project master BPM. The sample card's Tempo controls set original BPM (manual or Tap), Repitch, and start Now, Beat or Bar. Sample playback in Loop mode follows the master only with Repitch selected. The card shows original and effective BPM separately.
- A loop card can calculate Original BPM from the selected source duration and a whole count of beats or 4/4 bars. The button previews the calculated BPM and applies it through the normal Original BPM edit, which supports Undo and existing project storage.
- An independent loop with an Original BPM shows a playback BPM knob and number field on its card. Both edit the existing playback rate. Running speed changes crossfade briefly at the current loop position and reuse prepared loop audio. The original BPM and the playback rate save in the existing project format.
- Beat Offset shifts an independent or master-synced loop by up to half a beat either way. Ctrl-drag gives 0.001-beat steps. The user offset saves separately from the captured master phase. Running loops crossfade to their new position at the same rate, and Undo restores the prior offset while playback continues.
- Align Beats samples both playing loops at a shared audio time. It uses each trim start as a beat anchor and writes the target's new Beat Offset through the existing crossfade and Undo path. Both loops retain their BPM, and the project saves the offset without a reference link.
- Link Sync stores a reference card ID in the follower's tempo settings. Each card belongs to one pair. The reference can run independently or follow the master. The follower uses its ordinary loop player and crossfades to the reference's tempo and phase after timing changes. A stopped reference leaves the follower at its last rate and the link resumes when both cards play. Deleting the reference, leaving Loop mode, or moving outside the follower's available rate range releases the pair. Linked playback uses the trim starts as beat anchors and works across repeats for loops trimmed to whole beats.
- A shared 4/4 phase begins with the first synchronized loop. Later loops enter at the appropriate source offset. A tempo change preserves the grid phase, updates running rates in place and retimes queued starts. Resume rejoins the current grid. Trim regions to an exact whole number of beats for repeating beat alignment.
- The [benchmark and licensing record](decisions.md#m7-tempo-sync-and-stretching) covers pitch-preserving options for a later mode.

### Canvas

- Sound cards use a shared, approximately square footprint at rest and grow when details or the expanded waveform are open. Start, End, Level, filter cutoff, and resonance use vertical-drag knobs with displayed values and native keyboard adjustment.
- **Zoom to selection**, **Drag audio**, and the grip on the selected waveform act on the waveform selection. Copies to an empty card, the canvas or a pad share the source and carry fade settings. When a region with fades is appended to a sample, the clip keeps those fades in its audio so they follow it through reordering. A combined card lists sequential clips. The **Record from** field and layer count belong to overdub, with **Undo last layer** on the card.
- Left-drag on empty canvas space selects intersecting sound things (`selectionOnDrag`, partial selection).
- Dragging selected sound things moves the selection; ordinary node dragging remains available.
- Middle-drag pans the canvas background. Over a zoomed waveform, it pans that waveform.
- **×** deletes one card. Backspace removes the selected cards. Deleting a card stops its playback and preserves audio still used by other cards.
- Dragging a card near another snaps adjacent edges with a 12 canvas-unit gap. Group drags preserve spacing. When older cards are loaded or a card grows into another, the layout separates the overlapping cards using their measured bounds.
- React Flow MiniMap and zoom controls use dark styling.
- The waveform, transport, duplicate button and setting controls use React Flow's `nodrag`, `nopan` and `nowheel` interaction classes. The waveform starts region edits on primary-button input.
- The upper-left canvas is clear of status overlays. Project operations and errors appear inline in the footer. Automatic workspace restore has no success message.

### Drum racks

- **Create drum rack** makes a new card from the selected region of a sampler. Each rack references the original source ID. Deleting the sample card preserves audio while a rack still references it.
- Transient, beat and equal-region modes generate markers within the selected range. Clicking the waveform selects the slice at that time, and double-clicking adds a marker. Drag a flag at the top to move it. The first flag can move back to the beginning of the source and forward up to the minimum spacing from the next marker or rack end.
- Each rack has up to six complete banks of 16 pads. Slicing expands the bank count to fit the detected or requested slices. The **Banks** selector sets the count manually. Drag a selected waveform region or audio file onto any slot. The overview switches banks by click, arrow key, or drag hover.
- The rack **Default** provides Trigger or Gate for all pads that inherit it. Trigger plays through. Gate releases on computer-key up, MIDI note off or pointer release. The selected pad's sound panel allows a mode override and edits its fades, pitch offset and ADSR.
- Click pads directly, or select or arm the rack for the printed computer keys and MIDI. Pads 1–92 retain notes 36–127 and the last four use notes 32–35. The pad lights follow active voices, separately from the edit selection. Playing a pad in a **Mute group** releases the other pads in that group in the same rack.

## Persisted data and compatibility

### IndexedDB schema

- Database: `soundthing-workspace`
- Database version: `1`
- Object stores: `audio-sources` (keyed by `id`) and `workspaces` (keyed by `id`)
- Workspace record IDs are `current` and `previous`. Each includes the sound things and an unsaved-changes flag. Earlier records without the flag load as saved.

Audio-source record fields, defined in `src/storage/workspace.ts`:

- `id`
- `name`
- `mimeType`
- `size`
- `blob`
- `duration`
- `waveform`
- `contentHash` when computed

Stored sound-thing fields, defined in `src/storage/workspace.ts` and assembled from React Flow node data in `src/App.tsx`:

- `id`
- `sourceId`
- `sourceName`
- `duration`
- `waveform`
- `position: { x, y }`
- `playbackRate`
- `volumeDb`
- `loop`
- `sampleStart`
- `sampleEnd`
- `loopStart`
- `loopEnd`
- `mode: "instrument"` and `instrument` settings for instrument cards. Missing mode loads as a sampler.

### Sampler settings and invariants

`PlaybackSettings` is defined in `src/audio/playback.ts` and includes these fields.

- `playbackRate`
- `volumeDb`
- `loop`
- `sampleStart`
- `sampleEnd`
- `loopStart` and `loopEnd` (legacy-compatible persisted fields; the current playback loop uses the selected sample region instead)
- Optional `fadeIn` and `fadeOut` in source seconds for sample cards and instruments. Pads hold their own fades and may also store an envelope, gate mode, and pitch offset.

The workspace and project-file modules normalize sample boundaries. The minimum selected region is up to 10 ms, limited by source duration. The intended invariant is `0 <= sampleStart < sampleEnd <= duration`. Sample-region positions are measured in seconds relative to the original source; future tempo values are planned in BPM and beat positions. Do not rename or remove persisted fields without a migration or compatibility mapping.

Instrument settings persist the root note, polyphony, hold mode, attack, decay, sustain, release and velocity sensitivity. Device, channel, arm state and held notes belong to the live session. A sampler's `tempo` stores original BPM, sync mode and quantization. The workspace snapshot stores master BPM and restores it in both current and previous workspaces.

### Portable project format

- Format identifier: `soundthing-project`
- Version `1` for sample-only exports, `2` when an instrument is present, `3` when the master BPM differs from the default or a sampler has tempo settings, and `4` when a basic drum rack is present. Version `5` preserves blank cards, combined region lists, and rack pad counts and external sample overrides.
- ZIP archive contains `manifest.json` and audio data under `audio/`.
- Manifest contains `format`, `version`, `createdAt`, `soundThings` and `audioSources`.
- Each project audio-source entry includes source metadata and an `archivePath`; the audio bytes are stored at that path.
- The loader validates the archive, manifest, sound-thing fields, source metadata, archive paths, byte lengths and source references before returning an imported project.
- Legacy sound things without sampler boundary fields default to the full source on load.
- The loader reads versions 1–12. A missing master tempo in older files defaults to 120 BPM. Versions 4 and up validate rack settings and pad lists. Versions 5 and up validate dropped pad and composite region sources. Versions 6 and up validate stored filter settings and single-output routes with existing destinations. Versions 7 and up carry overdub checkpoints and their audio. Versions 8 and up validate loop MIDI bindings and retain the selected overdub input. Versions 9 and up store blank-card MIDI Record bindings and valid input and length settings. Version 10 adds sample fades, version 11 adds note and pad voice settings, and version 12 adds instrument tuning, rack trigger defaults and pads 93–96. Partial banks in older projects round up to a full bank. Exports use the earliest version that can represent their settings.

### Current project-open and storage behavior

- On open, the app validates the archive and prepares audio before replacing either workspace record. One IndexedDB transaction writes imported sources, the previous snapshot and the new current snapshot. A failed decode or write leaves the existing workspace and recovery slot available.
- The current canvas prompts before replacing unsaved edits. **Restore previous workspace** swaps it with the saved previous canvas. Playback stops on a successful switch, and the restored canvas keeps its sound settings and positions.
- Identical imports reuse a stored source ID by SHA-256. The app backfills hashes and materializes readable legacy File-backed audio. File names remain per card.
- **Protect browser storage** requests browser persistence. The app warns before retaining audio with at least 100 MB of decoded samples or ten minutes of stereo audio. These thresholds are set in `src/audio/importSize.ts`.
- The downloaded `.soundthing` archive is the portable backup. The workspace slots share the site’s browser storage.
- **Save and clean unused audio** saves and exports first, then previews the number of unused sources and asks for confirmation. Collection protects the live canvas, the current and previous snapshots, and sources used by the open edit history. The deletion transaction rechecks these references and limits deletion to the approved set.
- Current tabs hold shared Web Locks while their canvases are open. Cleanup uses an exclusive lock after checking for active, paused, or pending playback. Users should close older tabs because they do not participate in the lock.
- Archive-wide decompression limits remain open.

## Build, CI and verification

Available scripts:

```sh
npm install
npm run dev
npm run typecheck
npm test
npm run build
npm run preview
npx playwright install chromium
npm run test:e2e
```

`npm run build` runs `npm run typecheck` followed by `vite build`.

The updated GitHub Actions workflow targets pushes and pull requests on `main`. It uses Node 24 and runs `npm ci`, typecheck, Vitest, the production build and Playwright Chromium. The browser suite checks the built assets, so build before running it.

### Test infrastructure

- Vitest checks WAV generation and the archive read/write contract. Playwright exercises signal analysis, transport, simultaneous playback, disk-file retention, IndexedDB restoration and portable archives in fresh browser storage.
- The fixture generators create segmented tones and impulses. The golden archive was exported through the accepted 0.3.0 application using synthetic audio.
- The analyser, engine snapshots and offline render helper are available to the browser suite through `window.__soundthingTest`. Vite loads the hook only in development when `VITE_TEST_HOOKS=1`. The production bundle test also runs after a build with the flag set.
- The sampler and canvas acceptance inventories below cover the remaining automated and human checks.

### Verification evidence labels

Use these distinctions in future updates:

- **PASS:** a check actually ran or trustworthy results exist for the exact candidate.
- **FAIL:** a check ran and did not meet its expectation.
- **BLOCKED:** a concrete environment, permission, dependency or platform limitation prevented execution.
- **NOT RUN:** the check was not attempted.
- **Implemented:** code exists, but behavior may not have been tested.
- **User-confirmed:** the user reports the behavior works in their environment.
- **Accepted:** required acceptance gate has been met, or a specific blocked limitation has been explicitly accepted by the user.

A source inspection, test plan, successful build, or test file existing is not behavioral execution evidence.

## Development workflow and documentation

Soundthing initially adopted the [Development State Machine Workflow](https://github.com/KRMRGold/Meta-Modules/blob/main/workflows/Development-State-Machine-Workflow.md) at internal version **1.6.0** and follows the current canonical workflow.

The project design also records these applicable Meta-Modules: PAFC, Intent & Clarity, Discovery & Exploration, Capability & Agency, Testing & Verification, and Tool Use and Consent Boundaries.

Use the workflow proportionately:

- Preserve the last accepted code version and identify each candidate by exact SemVer version and commit.
- Implement one milestone at a time; do not begin the next milestone while required acceptance checks remain unresolved.
- Inspect the candidate, run available checks, repair failures and rerun affected regression tests.
- Update this document from actual evidence, not planned behavior.
- Keep one current file per living document; Git history is the revision archive.
- The user prefers direct commits to `main` for this solo project, no unnecessary PR workflow, and no proliferation of versioned document copies.

### Documentation roles

| Document | Role | Current state |
|---|---|---|
| `Design-v0.1.0.md` | Product vision, principles, scope, product decisions and open design questions | Exists; v0.1.4 |
| `build-spec.md` | Detailed milestone plan, architecture contracts, test plan, risks, non-goals and milestone acceptance criteria | Exists; v0.1.0 |
| `docs/MAINTENANCE.md` | Current implementation map, accepted/candidate state, persistence, evidence, known risks and next work | This file |
| `docs/TEST_RECORD.md` | Latest candidate test run with commands and evidence | Exists |
| `docs/decisions.md` | Evidence-backed records for significant technical spikes and deviations | M5 voice engine decision and measurements |
| Milestone document | Reconciled reconstruction-quality specification for a declared complete milestone | Create only when the user declares the app complete to the desired scope |

Do not create the test record or decisions log just to populate the folder. Create them when M1/M5 or later work makes their distinct purpose useful. This maintenance file remains the one current operational document.

## Roadmap and milestone state

The build spec maps its milestones to the design document's stages. The sequence below is the current proposed order; it is not a claim that future features are approved in every detail.

| Milestone | Purpose | Current state / gate |
|---|---|---|
| M1 | Baseline, code map, candidate/tag inventory, automated test harness, deterministic fixtures, golden 0.3.0 project and CI expansion | Harness implemented and 0.5.1 hosted CI passed. No local or hosted tags were present when checked. |
| M2 | Verify the sampler introduced in 0.4.1 | 0.5.2 fixes One-Shot duration, sharp loop transitions and slider units. Local automated checks passed. Listening, normal use and exact hosted CI remain open. |
| M3 | Verify the canvas interactions introduced in 0.5.0 | Automated checks passed in 0.6.1 after fixing pan, zoom and region-edit conflicts inside cards. Physical-mouse feel and exact hosted CI remain open. |
| M4 | Source retention, deduplication, storage safety and recoverable project opening | 0.8.0 adds reference-aware cleanup to the source reuse, recovery and storage safeguards in 0.7.0. Hosted CI remains open. |
| M5 | Research and prototype the note-triggered voice engine | 0.9.0 implements a native voice bank behind the engine API. The [decision record](decisions.md) compares both Tone.js alternatives. The [test record](TEST_RECORD.md) covers local acceptance. |
| M6 | Sample-based instruments and live MIDI input | Implemented in 0.10.0 with computer-keyboard fallback and version 2 archives. Physical MIDI acceptance and hosted CI remain open. |
| M7 | Master tempo and synchronization | 0.12.0 implements the shared grid, manual and tapped source BPM, quantized starts and repitch. Pitch-preserving stretch remains research. |
| M8 | Slicing and drum racks | 0.14.0 adds draggable slice markers and drop targets for file audio and card regions. Rack size is configurable up to 92 pads in banks of 16. Real-loop and physical MIDI acceptance remain open. |
| M9 | Audio/control graph, effects racks and routing | 0.15.0 adds the master peak meter and single-stage filter routing with generated wires, live bypass, undo and archive persistence. Filter chaining, additional effects, scope, sync and control ports, and sidechain work remain planned. |
| M10 | Automation and LFOs | Planned: parameter registry, compatible control connections, tempo-locked looping automation patterns and LFO modulation. |
| M11 | Recording, export, recovery and desktop evaluation | 0.16.0 adds manual and fixed-bar live loop capture on blank cards. 0.17.0 adds one-pass overdubs with undo on playing loops. 0.18.0 adds single-card overdub inputs. 0.19.0 adds MIDI Learn for loop transport and overdubbing. Offline graph export, recovery snapshots, individual card outputs for the general recorder, and desktop evaluation remain open. |

## Recording and sample editing

- **Silence selection** quiets the selected audio at the same length. **Add a gap** inserts time before or after the selection, at a source time, or between clips. It retains the whole source and sets sample and instrument playback to the resulting full length. Pad gaps affect the pad's region. Optional 3 ms fades smooth the edit.
- **Keep selection** trims a sample or instrument to its playback range. **Reverse** flips the full waveform and mirrors the playback region. Combined cards retain their clip list in the new order or range. **Reverse pad** edits the selected slot's audio independently. The edits use managed audio sources and the existing archive format and Undo history.
- The open canvas holds 200 undo steps. History covers card layout, creation, deletion, playback settings, audio edits, pad assignments, and project tempo. A pointer drag is one step. Playback, selection, viewport changes and bank browsing are session controls. Saving keeps history available. Closing, reloading, or switching workspaces clears it.

- Blank-card **Record loop** captures PCM from the master mix or a browser audio input. The input is left out of speaker monitoring during capture. One take can be active at a time. Manual recording stops on command or at two minutes. Fixed capture starts at the next bar and uses the chosen number of audio frames for 1, 2, 4 or 8 bars. Master BPM stays fixed during a fixed take. Playback joins the current clock phase once the sound is ready. The optional phase marker is saved with existing tempo settings. Older versions can still play the WAV.
- Blank cards can learn **Record**. A second press finishes a running manual take. Fixed takes finish after the chosen length. Since 0.21.0, completing the first take moves the learned trigger to the same card's **Overdub** action. A mapped mic take keeps the mic as its overdub input. A mapped mix take uses the default **Other cards** input. Undoing the initial take restores the blank card's Record binding and recording settings. The completed card uses the existing sample MIDI settings in the project format.
- **Overdub** starts at the playing region's next wrap and captures a single cycle from the microphone or the sum of other cards before filter routing. The rendered mix keeps the base region, rate, and tempo. A short phase-preserving crossfade swaps it into playback. **Undo overdub** swaps back to the previous mix. The workspace and archive retain up to 200 checkpoints per card. Each checkpoint uses a full audio source and counts toward storage. Destructive region edits such as combining or inserting silence operate on the current mix and clear its overdub stack as part of that undoable edit.
- The overdub input picker also accepts a single named sample, instrument, or drum rack. It taps that card's audio before filter routing and supports cards that begin playing after the overdub is armed. If the input card is deleted during a take, capture is cancelled and the user chooses another input before starting again.
- Toolbar recording taps the live master output. The browser provides audio input and shared audio after the user chooses a source. The app can include those inputs in the take without sending them to the speakers.
- The recording monitor reads peaks from each channel of the recorder's own feed. The toolbar and card previews show a rolling waveform and elapsed audio-clock time only during active capture. Fixed lengths show progress along the bottom of the waveform. The display keeps a fixed-size history and releases its frame callback when the take ends or is cancelled.
- A combined card plays a rendered WAV with regions placed sequentially. Its ordered region list retains source IDs and sample times so editing and reopening work with the original audio. The render accepts up to 64 regions and ten minutes of total duration.
- Confirm physical input and a browser-provided shared audio source during acceptance. Use the live-looping design to prioritize future routing, capture, and performance work.

### Waveform performance backlog

- Run `node tests/bench/waveforms.mjs` with Playwright Chromium or set `PLAYWRIGHT_CHROMIUM_EXECUTABLE` to an installed browser. The benchmark exercises 20 and 50 cards with one shared stereo source or distinct stereo files, both idle and playing. It captures open and restore time, decoded audio and canvas memory estimates, frame timing, canvas paints, and silent blocks at the browser audio graph.
- Compare future changes against the [local benchmark](TEST_RECORD.md#live-trim-and-waveform-load-candidate-0142) on the same hardware and browser. Continue profiling long sources and denser projects before changing waveform caching or offscreen playhead updates.

### Waveform feedback

- The [moving playhead](../build-spec.md#sampler-waveform-playhead) is implemented in 0.6.0. The sampler listening and normal-use checks remain open.
- Add the [live waveform scope](../build-spec.md#m9-audiocontrol-graph-effects-racks-and-routing-design-stage-6) with M9 routing.

### M1 baseline and test-harness tasks

- The baseline and candidate commits are present locally. Both `git tag --list` and the hosted tag inventory were empty. The tag operation requires explicit authorization under the current workflow.
- GitHub reported a successful Build run for 0.5.1 commit `d08490f`.

### Candidate acceptance inventories

**0.4.1 sampler:** verify region bounds and displayed duration (including dragging past source edges); One-Shot starts/ends exactly at selected boundaries; Loop repeats only the selected region and remains clean across multiple loops; pause/resume position; rate/level changes; independence of two sound things sharing a source; workspace and project persistence; 0.3.0 compatibility; keyboard-accessible start/end sliders with values exposed in seconds. Human checks include listening for buzzing/clicks and one normal-use session.

**0.5.0 canvas:** MiniMap/control contrast; selection rectangle; group movement; ordinary single-node movement; middle-mouse pan without changing selection; controls inside nodes do not trigger drag/selection; zoom and MiniMap navigation. Human check: gestures feel right with a real mouse.

Detailed step-by-step criteria remain in the design document and build spec; this list is the maintenance test inventory summary.

## Storage and project safety work (M4)

The build spec identifies these concrete improvements:

- SHA-256 content hashes on import; reuse matching sources and remap references rather than storing duplicates. Keep existing opaque source IDs stable for existing data and backfill hashes on first load.
- Reference-aware cleanup: delete a source only when no sound thing references it and no active operation uses it; never clean up during playback.
- Import warning for long or memory-heavy audio (proposed defaults: 10 minutes of stereo audio or approximately 100 MB decoded).
- Request persistent browser storage with `navigator.storage.persist()`; show whether the request was granted and warn if denied.
- Before replacing a workspace on project open, retain one recoverable previous-workspace slot and prompt for unsaved changes.
- Validate the complete archive before touching the current workspace; apply an open atomically so a failed import cannot leave a half-replaced workspace.
- Test repeated project opens, shared-source deletion, randomized reference lifecycles, restore-previous-workspace, large-file warnings, golden fixtures and browser restart/site-data behavior.

### Decisions and remaining work

The user approved reusing byte-identical audio on December 4, 2026. Existing source IDs remain stable and cards keep independent settings. Cleanup runs only from the explicit save-and-clean action, with the confirmation and workspace checks above.

## Architecture contracts for future work

These are target contracts, not current implementation facts:

1. The audio engine should expose a small framework-independent API for loading sources, creating voices, applying settings, playing/stopping, reading playhead state, disposal and events.
2. Sampler calculations should be pure and independent of Tone.js and wall-clock APIs.
3. Application state should own sound things, sources, project data and (from M9) the typed audio/sync/control graph.
4. React Flow renders the graph and handles spatial interaction; it must not become the authority for audio routing, synchronization or modulation.
5. The application owns source retention/reference counting; the audio engine owns decoded buffers/voices only while the application says they are live.
6. Every player, voice and analyser needs an explicit disposal path; callbacks must not fire after disposal.
7. The future audio graph uses typed `audio`, `sync` and `control` ports. Connections must be validated; audio cycles are rejected unless an explicit delay makes them safe. The application graph is authoritative and is compiled into Web Audio nodes.
8. Project format changes require migrations. Accept older supported versions through a migration chain, reject newer versions with a clear version-specific error, validate before modifying the workspace, and never partially apply a failed open.
9. Keep audio source bytes immutable; transformations create new source assets and preserve provenance.

## Risks and non-goals

### Known project risks

| Risk | Current mitigation / required response |
|---|---|
| 0.4.1 and 0.5.0 may contain regressions | Verify before feature expansion; do not infer acceptance from user saying an interaction is pretty good |
| Project format changes could break saved work | Golden fixtures and explicit migrations are not implemented yet |
| Unreferenced audio can accumulate | Content-hash reuse limits duplicates. Save and clean unused audio collects unreferenced browser audio on request. |
| Browser storage can be evicted; decoded audio can consume substantial memory | Browser storage protection and a decoded-size warning are implemented. Keep portable project files for recovery. |
| Opening a project replaces the current workspace | Recoverable previous-workspace slot and unsaved-change prompt planned |
| Voice architecture may constrain instruments/drum racks | M5 verified the native voice bank. M6 checks MIDI hardware, envelopes and playback feel. |
| MIDI support and latency vary by browser/device | Feature detection, clear unsupported-browser message and human hardware tests |
| Time-stretch libraries may have restrictive licenses | M7 records the MIT-licensed Signalsmith and Tone candidates and the GPL/commercial Rubber Band options. |
| Web Audio has no native external sidechain input | M9 AudioWorklet/ducker spike with fallback to no sidechain |
| Automated checks cannot judge sound quality | Combine signal/analyser/offline-render checks with human listening |
| Canvas and audio graph can drift apart | Application graph is authoritative; generate canvas edges from it and test consistency |

### Non-goals from the current build spec

Do not build these unless the user deliberately changes scope:

- VST or other third-party plugin support.
- MIDI-file import, MIDI output to hardware, or MIDI System Exclusive support.
- A conventional timeline/arrangement view; automation is currently planned as looping patterns locked to master tempo, keeping the canvas non-timeline.
- Cloud sync, accounts, collaboration, telemetry, backend services or network requirements.
- Mobile-first layout or Safari support.
- A rewrite of existing canvas/audio code purely for style.
- Changes to accepted 0.3.0 behavior outside a recorded milestone.

The build spec proposes current Chrome and Edge as supported targets, Firefox as best-effort for playback, and Safari as unsupported. This browser policy is marked **proposed / not yet confirmed by the user**. M6 detects Web MIDI availability and requests permission from the **Enable MIDI** button.

## Open decisions and deferred UX questions

- **Live sample-boundary editing:** should playback continue while dragging start/end? If yes, should changes affect the current voice immediately, only the next trigger, or be selectable? Current behavior stops playback on boundary changes.
- **Large-file warnings:** confirm practical warning thresholds and user-facing behavior before implementation.
- **Browser support:** Chrome/Edge target and Firefox best-effort remain proposed, not confirmed.
- **Canvas gestures:** selection/move/pan are implemented and user-reported as pretty good; opening and playing gestures remain open.
- **Source retention/provenance:** future transformations should preserve source lineage and never silently mutate a shared source.
- **Audio architecture choices:** voice engine, time-stretch, transient detection, sidechain and desktop packaging each require the research/spikes described in the build spec.
- **Effects, connection types, automation, LFOs, original-tempo markers, recording and desktop capabilities:** use the build spec's milestone spikes and acceptance criteria rather than deciding them prematurely.

## Maintenance rules

- Keep this as the single current maintenance document; update it in place. Git history is the archive.
- Keep the design document focused on vision, principles and product decisions; keep the build spec focused on milestone plans and detailed acceptance criteria.
- Update the current state and code map when implementation changes. Distinguish designed, implemented, source-checked, runtime-tested, user-confirmed, accepted and deferred work.
- Preserve persisted field names and project compatibility. Any data-shape change needs an explicit migration/compatibility plan.
- Do one milestone at a time. Inspect the existing code before editing; do not implement a roadmap item merely because it appears in the build spec.
- Verify against the exact commit. Report PASS, FAIL, BLOCKED or NOT RUN honestly. User-run checks and automated checks are different evidence.
- Prefer the existing stack and dependencies. Justify new dependencies by a concrete need.
- Do not add backend services, analytics or network requirements; the project is browser-first and local.
- The user prefers direct commits to `main` for this solo project, one living document per purpose, and Git history for provenance. Avoid unnecessary versioned document copies or PR overhead.
