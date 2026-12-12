# Soundthing test record

## Original BPM from region length candidate 0.34.0

Built locally from `main` at `666ce03`. The focused Chrome check calculated 100 BPM from four beats in a trimmed 2.4-second region, verified the equivalent bar entry, rejected a count outside the supported BPM range, and checked that an edit to the selection updates the preview before the BPM is applied. Undo restored the prior Original BPM. The unit tests cover exact BPM limits, fractional results, and invalid counts or duration.

## Link Sync candidate 0.33.0

Built locally from `main` at `666ce03`. The production build and 42 unit tests passed. Chrome measured a follower matching changes to its reference's playback tempo and phase, holding tempo during a pause, and realigning on resume. It verified portable reopen of a saved link, a master-synced reference, and live playback at the last tempo after unlink or reference deletion.

At desktop and 390-pixel widths, the production preview linked a 100 BPM follower to a 120 BPM reference, followed a change to 110 BPM, and kept the follower playing at 110 BPM after unlinking.

## Align Beats candidate 0.32.0

Built locally from `main` at `666ce03`. The production build and 41 unit tests passed. Seven focused Chrome checks covered playback BPM, beat offsets, and alignment. The alignment check used a master-synced reference and a free-running target. It measured their phases before and after alignment and Undo, confirmed that both kept playing at the same BPM, and verified that a later adjustment to the reference left the target unchanged.

## Beat Offset candidate 0.31.0

Built locally from `main` at `666ce03`. The production build and 40 unit tests passed. Six focused Chrome checks covered playback tempo and beat offset. The new checks measured the expected phase shift on one running loop while another stayed at its own timing, verified Ctrl-drag at one tenth the normal movement, and covered reset, playing Undo, paused adjustment, and portable reopen. Master-synced playback kept its expected pitch while shifting position.

The production preview showed the same Ctrl-drag adjustment and unchanged BPM at desktop and 390-pixel widths. Projects with a nonzero offset use format 13 and preserve the captured phase separately.

## Per-card playback BPM candidate 0.30.0

Built locally from `main` at `666ce03`. The production build and 39 unit tests passed. Chrome checked that setting a running bass loop to 120.25 BPM kept its position, left the drum loop at its own speed, and preserved the setting through Undo and portable reopen. An audio capture measured the expected pitch before and after a live speed change and found no gap longer than 5 ms around the transition.

The production preview verified exact BPM entry, dragging the BPM knob, and continued playback at desktop and 390-pixel viewport widths. Master-synced loops continue to use the project tempo.

## Waveform selection and slicing candidate 0.29.1

Reproduced three failures in Windows Chrome on local `main` at `666ce03`. A selection ending a pixel inside the waveform stopped short of the source start. Double-click slicing failed with 16 filled slots and after switching from a loaded pad's waveform to Slices.

The production build, 39 unit tests, and eight focused Chrome checks passed. The checks verified exact source boundaries, including a fractional duration and a zoomed instrument waveform. They also covered opening a second bank on insertion, keeping the slice view open after editing a loaded pad, and keeping One-Shot, Loop, and tempo-synced playback running during trim drags.

## Playable piano and waveform controls candidate 0.29.0

The production build and 39 unit tests passed. Focused Chrome checks covered rack waveform highlights from pad clicks, computer keys, and simulated MIDI while a different slice was selected. They verified that Full restored the entire source during playback and kept both trim boundaries. The on-card piano played its own instrument while another card was armed, and releasing the pointer outside the key stopped the held note.

Production previews checked card layouts at 1,440- and 390-pixel viewport widths and played the piano with a mouse and emulated touch. The rack retained double-click slicing and the Banks selector after removing the two extra buttons.

The full Chrome run passed 96 of 97 tests. The instrument and rack routing test found a missing visual wire after adding a filter. After updating the connection points when an audio output appears or disappears, all eight focused Chrome checks passed, including the failed routing case. MIDI verification used simulated input.

## Live recording preview candidate 0.28.0

The production build and 39 unit tests passed from the local 0.27.0 working tree based on `9c874fb`. Six focused Chrome tests covered toolbar capture, manual and fixed loops, one-pass overdubs, cancellation, and simulated mic input. The waveform showed signal from the recorded feed and cleared after capture. The mic capture still kept the input out of the speaker mix. Production previews showed the card and toolbar controls at desktop and 390-pixel widths.

## Drum banks and instrument pitch candidate 0.27.0

The production build and all 39 unit tests passed from the local 0.26.0 working tree based on `9c874fb`. Unit coverage includes full banks generated by slicing, existing MIDI note assignments, a legacy 92-pad project, and archive restoration of rack defaults, pad overrides, and instrument tuning.

All six focused Windows Chrome tests passed. They covered native waveform drag into an empty bank, a dropped file on pad 96 after reopen, rack Gate and per-pad Trigger on key release, and pitch changes during a held note with simulated MIDI bend applied on top. The production preview showed the controls at desktop and 390-pixel widths and confirmed that the drag edge renders without dots.

## Gap insertion and reverse candidate 0.26.0

The production build, all 35 unit tests and four focused Windows Chrome tests passed from the local 0.25.0 working tree based on `9c874fb`. The browser checks measured silence at the inserted gap and signal on both sides, verified that Keep selection crops independently, and played reversed audio on a sample, instrument, and individual drum pad. Undo restored the sample's original trim and the pad's prior audio.

## Region dragging and note controls candidate 0.25.0

Verified in Windows Chrome from the local 0.24.0 working tree based on `9c874fb`.

- The production build and all 33 unit tests passed. Archive tests reopened instrument fades and Gate, a first slice moved before the original trim, and independent sound settings for sliced and loaded pads.
- The broader Chrome run passed 58 of 59 checks. The remaining rack test attempted to reload before saving the workspace. After adding the explicit Save project step, that check passed on rerun and restored the pad's fades, pitch and Gate setting.
- Browser checks covered native region dragging to pads and blank cards, audio analysis of a fade after appending a region, note and pad feedback, MIDI pitch bend on a held note, independent pad settings, Gate release, and moving the first marker forward and back. The production preview fit the controls at desktop and 390-pixel viewports. MIDI inputs were simulated.

## Sample fades candidate 0.24.0

Tested December 10, 2026 in Windows Chrome from the local 0.23.0 working tree based on `9c874fb`.

- The production build and all 32 unit tests passed. The project archive test verified independent fades on cards with shared audio, unchanged audio bytes and rejection of invalid fade values.
- All 27 focused Playwright tests passed across the sampler, tempo and overdub suites. Offline renders verified quiet edges and full-volume interiors on One-Shot playback and on consecutive Loop and tempo-synced Loop passes. Browser interactions verified a knob edit and Undo during playback, waveform fade guides, local workspace restoration and portable project reopen.
- The production preview confirmed the four knobs fit on one row at desktop and at a 390-pixel viewport. An initial browser run timed out in the zoom case after Vite reloaded the app during the run. The unchanged zoom check passed in the final run. Listening through physical speakers or headphones remains unverified.

## Sampler and rack controls candidate 0.23.0

Tested December 10, 2026 in Windows Chrome from the local 0.22.0 working tree based on `9c874fb`.

- The production build and all 31 unit tests passed. The production preview showed the new knobs, overdub panel, and slice flags on desktop and at a 390-pixel viewport without card overflow.
- The full browser run passed 81 of 83 tests. One canvas drag ran into a neighboring card and one MIDI Learn button was intercepted after its panel expanded. Both checks passed on rerun after using a clear drag path and keyboard activation.
- Browser coverage included trimming with the new controls, silencing an interior range without changing the source duration, undo, and recording layers from selected inputs. Rack coverage included selecting the full slice from the waveform, placing and moving markers, lighting pads from clicks, letter and number keys, and simulated MIDI. Matching mute groups released the previous pad and its light. Physical MIDI hardware remains unverified.

## Compact card layout candidate 0.22.0

Tested December 10, 2026 in Windows Chrome from local `main` at `9c874fb`.

- The production build, typecheck, and all 31 unit tests passed.
- All 82 tests passed in the final Windows Chrome run, including waveform trimming during playback, card snapping, knob input, MIDI, recording, and archive reopen.
- The production preview showed all five card types with compact closed layouts. Sample and instrument cards measured about 360 × 380 CSS pixels. The rack measured 360 × 402. Blank and filter cards measured 360 × 313. A loop card at a 390-pixel viewport had no horizontal overflow.
- The initial focused browser run exposed clipped waveform handles at the edges, two controls behind canvas panels, and an ambiguous tempo selector in tests. Handles now stay inside the waveform. The affected browser checks refit the canvas or use keyboard activation after expanding a card.

## Shared MIDI Record and Overdub button candidate 0.21.0

Tested December 6, 2026 in Windows Chrome from the local 0.20.0 working tree based on `4eb227e`.

- The build, all 31 unit tests, and all 18 focused instrument, recording, and overdub browser tests passed.
- One simulated CC button recorded a manual loop and overdubbed a held instrument note on the next press. The original audio kept playing. Undo removed the instrument layer, and undoing the first take restored the blank card and its Record binding.
- A saved blank-card note binding started a fixed-bar take with simulated microphone input, carried over as the completed loop's Overdub binding, and recorded a second pass from the same input. Existing dedicated Play / Stop and Undo overdub mappings passed their browser checks. Physical controllers and microphones remain unverified.

## Blank-card MIDI Record candidate 0.20.0

Tested December 6, 2026 in Windows Chrome from the local 0.19.0 working tree based on `4eb227e`.

- `npm run build` and all 31 unit tests passed. The archive test verified blank-card recording settings and binding restoration and rejected an invalid length and a record binding on a sample card.
- A simulated CC button started and finished a manual take while its backing loop kept playing. The new loop played on its own and Undo restored the original blank card and binding. A saved MIDI note mapping, microphone input, and one-bar length reopened in a fresh browser profile. The take ran for exactly one second at 240 BPM and played the captured 660 Hz signal. Another press during the fixed take left the scheduled end in place.
- The focused group passed 17 of 18 browser checks. The manual check timed out when clicking the nested MIDI disclosure after Undo left the card near the viewport edge. Keyboard activation verified the restored settings. Both MIDI recording checks passed twice in the targeted rerun. Physical MIDI and microphone hardware remain unverified.

## Loop MIDI Learn candidate 0.19.0

Tested December 6, 2026 in Windows Chrome from the local 0.18.0 working tree based on `4eb227e`.

- `npm run build` and all 30 unit tests passed. The format 8 test verified saved MIDI and overdub inputs, and rejected invalid and duplicate bindings.
- All 21 focused Chrome tests passed across instruments, racks, recording, overdub, and routing. The first run's new MIDI test sent its first command after reopen before the listener was ready. The rerun waited for the selected input to connect.
- The simulated MIDI controller started and stopped a loop, captured a layer from a playing instrument, and removed it while playback continued. Held CC messages fired once per press. A mapped note was reserved on its learned channel while unmapped notes still played the instrument. The bindings and the overdub input worked in a fresh browser profile after opening the exported project.
- Physical MIDI hardware and the full browser suite were outside the focused verification.

## Single-card overdub input candidate 0.18.0

Tested December 6, 2026 in Windows Chrome from the local 0.17.0 working tree based on `4eb227e`.

- `npm run build` and all 29 unit tests passed. The focused Chrome run passed all 11 overdub, loop recording, and routing tests. In the first run, four tests matched source names in the new menu as well as on the cards. The rerun identified cards by their accessible names.
- The selected lead started playing after the overdub was armed. Playback of the finished loop contained the base and lead frequencies, with the separate backing card's frequency absent after its transport stopped. Deleting the selected input cancelled a pending take, required a new selection, and left the existing loop and its undo history playable.
- Physical input and the full browser suite were not part of this candidate's focused verification.

## One-pass overdub candidate 0.17.0

Tested December 6, 2026 in Windows Chrome from the local 0.16.0 working tree based on `4eb227e`.

- `npm run build` and `npm test` passed, including 29 unit tests. The format 7 test checked filter routing and all audio needed to undo a layer, including the base card's combined regions.
- The full Chrome run passed 76 of 78 tests. The two failures sampled audio during a handoff or before the first analyser window filled. After adjusting those checks to measure the settled signal, both repetitions of all six overdub and routing tests passed on the same runtime build.
- Chrome verified stacked overdubs, exclusion of the base loop from the other-card input, live undo and redo, silence rejection, and cancellation on stop. A generated mic stream overdubbed onto a repitched loop while remaining unmonitored. The stream closed after capture, and the mix and its undo history worked in a fresh browser profile after opening the archive.
- A separate production preview smoke check passed overdub and undo with the bundled capture worklet and zero page errors. Physical microphone, sustained sessions with many overdub layers, and other browsers remain unverified.

## Blank-card live loop capture candidate 0.16.0

Tested December 6, 2026 in Windows Chrome from the local 0.15.0 working tree.

- The production build and 28 unit tests passed. Chrome passed 74 of 75 tests in the full run, including all four new capture checks. The existing grouped undo test missed its initial box selection once and passed all three targeted reruns.
- Manual mix capture filled the armed blank card and started playing without stopping its backing loop. Undo restored the blank card and stopped its voice. Cancelling left the backing loop playing.
- A fixed recording at 240 BPM captured exactly two seconds for two bars. It played at the expected synced rate and reopened from a portable project with the captured audio and tempo.
- A generated 660 Hz audio-input stream remained silent on the master during capture. The recorded card then played the 660 Hz signal, and the browser ended the media track. A physical microphone remains unverified.
- The production preview loaded the capture processor and played the recorded loop without page errors. The development server logged ResizeObserver notices when cards changed size.

## Master meter and filter routing candidate 0.15.0

Tested December 6, 2026 from the local 0.14.3 baseline at `4eb227e` on Windows using packaged Chrome and isolated browser profiles.

- The production build and 28 unit tests passed. Archive tests covered version 6 round trips and rejected missing destinations and duplicate routes.
- A playing sampler could be wired to a filter without stopping transport. The filtered level fell, bypass restored the dry level, and deleting the filter returned the source to the master. Undo restored the filter and its wiring. Reload and portable reopen restored filter settings and audible routing.
- Instrument notes and drum pad hits passed through a shared filter. The clip indicator latched at 0 dBFS, stayed lit after playback stopped, and reset on click.
- A production preview served the meter worklet and showed a live level and an audio wire on a 390-pixel viewport with no horizontal overflow.
- The full Chrome run passed 70 of 71 tests. The clip test originally relied on four oscillating signals starting close enough in phase. A fixed-signed synthetic fixture makes the overload independent of start phase. The updated check passed three consecutive reruns.
- Human listening, physical controllers, and other browsers remain unverified.

## Canvas edit history and silence insertion candidate 0.14.3

Tested December 6, 2026 on Windows from the local 0.14.2 working tree using generated audio and isolated Chrome profiles.

- The production build, 27 unit tests and all 68 Chrome tests passed. The history checks covered 200 undo/redo steps, grouped changes and redo invalidation.
- A grouped canvas drag undid in one step. Redo restored the same positions. A deleted card returned on undo, and a new edit cleared the redo stack.
- Cleanup preserved audio still referenced by edit history. After reopening the saved workspace, unused audio could be removed through the existing confirmation and recovery checks.
- The rendered sample contained the requested 250 ms interior gap, optional fades at its edges, and signal on both sides. Instrument and pad gaps were also exercised. A gap between two existing regions reopened in a portable project and could still be removed.
- History belongs to the open editing session. Loading a project or reloading starts a fresh history. Project archives continue to carry the edited audio and region references.

## Live trim and waveform load candidate 0.14.2

Tested December 6, 2026 against the local working tree on Windows using Chrome 158.0.8127.108 in a 1440 × 1000 headless viewport.

Start and End drags kept One-Shot, Loop, and tempo-synced playback running. The tests checked that playback preserves the active position inside the edited range and moves to the new start when the trim excludes that position.

The production build and all 25 unit tests passed. Chrome passed 66 of 67 checks in the full run. The existing tone-detector check missed its first tone on that run and passed all three targeted reruns. The offscreen playhead check confirmed that the marker stops drawing outside the viewport and catches up when the card returns.

### Waveform benchmark

The baseline uses the same live trim engine with the prior per-card playhead updates. The optimized candidate shares one animation frame for visible markers and moves them with transforms. Each row uses three idle and three playing runs. Frame intervals are the median of each run’s 95th percentile during the same canvas pan, canvas zoom, and waveform-zoom gestures.

| Cards | Stereo sources | Idle p95 before → after | Playing p95 before → after | Playing frames over 33.3 ms before → after | Decoded audio | Canvas RGBA estimate |
|---:|---:|---:|---:|---:|---:|---:|
| 20 | 1 | 6.2 → 6.2 ms | 12.3 → 12.3 ms | 0 → 0 | 1.10 MiB | 1.66 MiB |
| 20 | 20 | 6.2 → 6.2 ms | 12.2 → 12.1 ms | 0 → 0 | 21.97 MiB | 1.66 MiB |
| 50 | 1 | 18.2 → 18.3 ms | 36.3 → 36.2 ms | 11 → 8 | 1.10 MiB | 4.15 MiB |
| 50 | 50 | 18.2 → 18.2 ms | 36.4 → 36.3 ms | 20 → 7 | 54.93 MiB | 4.15 MiB |

The 50-source project opened in 3.65 s and restored from browser storage in 2.09 s on the optimized run. The browser audio monitor found no fully silent blocks in any playing scenario. Memory figures count decoded source PCM and estimated canvas backing pixels. Physical output, longer project files, and whole-browser memory remain unmeasured.

## Canvas, pads and silence candidate 0.14.1

Tested December 6, 2026 from the local 0.14.0 working tree on `main` with generated audio and isolated Chrome profiles.

| Result | Check | Evidence |
|---|---|---|
| PASS | Build and unit checks | TypeScript, Vite and all 25 unit tests passed. Vite reported its bundle-size warning. |
| PASS | Chrome regression coverage | 62 browser checks passed on the full run. The instrument test passed on a targeted rerun after its assertion was updated to cover both collapsed panels. |
| PASS | Canvas and waveforms | Middle-drag scrolled a zoomed waveform without changing its sample region or moving the canvas. Cards snapped to a 12-unit gap and stayed separate during dragging, batch import and waveform expansion. Group dragging still worked. |
| PASS | Pad banks and deletion | Six banks appeared for 92 pads. Click and arrow keys switched banks, and a filled pad was marked in the overview. The **×** button removed a sample card while its rack remained playable. |
| PASS | Silence and smoothing | The rendered audio contained the expected silent samples, signal and faded edges. The UI padded a sample, an instrument and a rack pad. The edited pad reopened and played from a portable project. |
| NOT RUN | Load and playback performance | Many-waveform profiling is in the maintenance backlog. Browser correctness tests did not measure performance. |

## Sample sources and recording candidate 0.14.0

Tested December 6, 2026 from the local 0.13.0 working tree on `main` using generated tones and isolated Chrome profiles.

| Result | Check | Evidence |
|---|---|---|
| PASS | Unit tests and production build | 25 unit tests passed. TypeScript and Vite passed. Vite reported its bundle-size warning. |
| PASS | Chrome regression suite | All 60 Playwright tests passed. |
| PASS | Slice editing and pad import | Dragging the second slice changed its start to 1.4 seconds. A WAV dropped onto pad 92 played at the expected frequency after portable reopen. |
| PASS | Waveform generation and combining samples | A drawn waveform and a generated triangle both produced audio. A selected region could be dropped onto the canvas or into a card. A combined card played the expected tone after reopening in fresh storage and could still edit its region list. |
| PASS | Master recording | Recording started during playback and produced a new card. After the original stopped, the recorded take played back at 440 Hz. |
| PASS | Narrow layout | At 390 px, the recording menu remained inside the viewport while the blank card's drawing controls were visible. |
| NOT RUN | Physical recording inputs and hosted CI | A physical microphone and the browser's shared audio picker still need a hands-on check. |

## M8 sample slicing and drum racks candidate 0.13.0

Tested December 5, 2026 from the local 0.12.0 working tree on `main` at `d08490f337be415d9a5c7eb032212cfa7add6017`. Used generated audio and isolated browser profiles with simulated MIDI.

| Result | Check | Evidence |
|---|---|---|
| PASS | Unit tests and production build | 25 unit tests passed. TypeScript and Vite passed. Generated stereo click detection stayed within 10 ms at 24, 44.1 and 48 kHz. Silence produced no markers. Sensitivity, slice bounds, sorting and the rack capacity were exercised. |
| PASS | Chrome 158.0.8127.108 | All 57 browser tests passed. The waveform zoom regression uses actual slider coordinates to avoid rounding the visible time labels. |
| PASS | Edge 158.0.4370.61 | All nine rack and instrument tests passed. |
| PASS | Rack playback | Clicking, the computer keyboard and simulated MIDI fired the expected tone slices. Two pads assigned to the same choke group left one playing voice. The parent and rack played simultaneously with one source. After deleting the parent, the rack still played. |
| PASS | Persistence and compatibility | Version 4 retained the rack, pad level, manual marker and source in IndexedDB and in a portable archive opened in a fresh profile. Golden sampler and earlier project-format tests passed. |
| PASS | Desktop and narrow layout | Inspected generated stereo percussion and its detected slice markers on desktop and at 390 px. The narrow layout had no horizontal overflow. |
| NOT RUN | Physical MIDI, real drum-loop listening and hosted CI | Tests used synthetic audio and simulated devices. The candidate is local. |

## M7 master tempo and MIDI reconnect candidate 0.12.0

Tested December 5, 2026 from the local 0.11.0 working tree on `main` at `d08490f337be415d9a5c7eb032212cfa7add6017`. Used generated audio, isolated browser profiles and simulated MIDI devices and permission states.

| Result | Check | Evidence |
|---|---|---|
| PASS | Unit tests and production build | All 21 unit tests passed. TypeScript and Vite passed. Covered beat and bar scheduling, phase-preserving tempo changes and archive version 3. |
| PASS | Playwright in Chrome 158.0.8127.108 | All 55 tests passed. |
| PASS | Playwright in Edge 158.0.4370.61 | All 10 tempo and instrument tests passed. |
| PASS | MIDI reconnect | A persisted browser grant reconnected after reload without the Enable MIDI button. A page interaction unlocked audio and a simulated MIDI note sounded and released. The prompt-permission, unsupported-browser and disconnect paths continued to pass. |
| PASS | Loop sync | The 120 BPM loop followed 90 BPM at 0.75×. Two loops entered on different beats and stayed within 3 ms of the test grid and each other across eight bars. A change to 150 BPM kept the active source and its phase, with no gap over 5 ms in the sustained-tone test. The original marker and sync settings survived IndexedDB and portable reopen. |
| PASS | Stretch comparison | Ran native repitch, Tone.js GrainPlayer and Signalsmith Stretch with the same browser fixtures. See the [measurements and licenses](decisions.md#m7-tempo-sync-and-stretching). |
| NOT RUN | Listening, physical MIDI and hosted CI | Stretch quality on real material and physical-controller behavior remain open. The tested candidate is local. |

## Waveform editor candidate 0.11.0

Tested December 5, 2026 from the local 0.10.0 working tree on `main` at `d08490f337be415d9a5c7eb032212cfa7add6017` using generated audio and isolated browser profiles.

| Result | Check | Evidence |
|---|---|---|
| PASS | Unit tests and production build | All 18 unit tests passed. Cached waveform extrema matched the decoded samples. TypeScript and Vite passed. |
| PASS | Playwright in Chrome 158.0.8127.108 | All 51 tests passed. |
| PASS | Playwright in Edge 158.0.4370.61 | All 17 sampler and canvas tests passed. |
| PASS | Waveform detail and navigation | Different signals in the two stereo channels appeared in separate lanes. Wheel zoom kept the pointer's time in place. Shift-scroll panned, and the region edges and playhead used the visible time window. Close zoom revealed the sample trace. Region zoom, full reset and expanded height passed. |
| PASS | Restored canvas and layout | The canvas recovered the saved cards without a status overlay. Inspected full and zoomed stereo screenshots and a 390-pixel layout without horizontal overflow. |
| NOT RUN | Hosted CI | Local candidate. |

## M6 instruments and MIDI candidate 0.10.0

Tested December 5, 2026 from the local 0.9.0 working tree on `main` at `d08490f337be415d9a5c7eb032212cfa7add6017`. Tests used generated audio, isolated browser profiles and simulated MIDI devices.

| Result | Check | Evidence |
|---|---|---|
| PASS | Unit tests and production build | All 17 unit tests passed. TypeScript and Vite passed. Tests checked note-on, explicit and velocity-zero note-off, all 16 channels, malformed input, both archive versions and rejection of invalid instrument settings. |
| PASS | Playwright in Chrome 158.0.8127.108 | All 49 tests passed, including the existing sampler, canvas and storage regressions. |
| PASS | Playwright in Edge 158.0.4370.61 | All 16 instrument and note-voice tests passed. |
| PASS | Playing and routing | Computer keys played the selected instrument. The armed card took precedence, and MIDI ignored events with no receiver or on a filtered channel. The playback policy sentence was absent while the sampler played. |
| PASS | Envelope, chord limit and note release | The rendered envelope reached its sustain level and released from its current level. MIDI velocity changed the signal level. Two overlapping chords respected the four-voice test limit. Disarm, device disconnect, blur and page hide cleared voices. Reconnecting an input preserved the active device choice. |
| PASS | Project compatibility | The old golden project opened. A sampler and its derived instrument shared one source. Instrument settings survived browser reload and portable reopen. |
| PASS | Layout | The toolbar fit at 390, 760 and 1440 pixels. Inspected desktop and narrow screenshots with the instrument controls open. |
| NOT RUN | Physical MIDI, latency and hosted CI | The automated tests provided MIDI events in the browser without a physical device. Controller feel, hardware disconnect and the exact hosted candidate remain to be verified. |

## M5 note-triggered playback candidate 0.9.0

Tested December 5, 2026 from the local 0.8.0 working tree on `main` at `d08490f337be415d9a5c7eb032212cfa7add6017`. Checks used generated audio and isolated browser profiles.

| Result | Check | Evidence |
|---|---|---|
| PASS | Unit tests and production build | All 13 unit tests passed. TypeScript and Vite passed. The browser suite confirmed the production bundle excludes the test hooks. |
| PASS | Playwright in Chrome 158.0.8127.108 | All 42 tests passed, including sampler, canvas and storage regressions. |
| PASS | Playwright in Edge 158.0.4370.61 | All nine note-voice tests passed. |
| PASS | Pitched regions and held loops | MIDI 48, 67 and 72 produced the expected dominant frequencies and source-region durations. The held 880 Hz tone wrapped before a 1,320 Hz segment at the next boundary. Two presses of the same pitch released separately. |
| PASS | Polyphony, scheduling and lifecycle | The render contained all 16 pitches and the seventeenth note replaced the oldest. Release interrupted an attack cleanly, silenced a voice before a future handoff, and canceled the scheduled replacement. All voices disconnected. Evicting one decoded source preserved the bank attached to another. |
| PASS | Live output | A note triggered on the immediate audio clock reached the master analyser and returned to silence after release. |
| PASS | Source review and comparison | Self-reviewed the voice allocator, engine lifetime and render fixtures. Corrected the future handoff release case. The three playback paths and benchmark results are in the [voice engine decision](decisions.md#m5-voice-engine). |
| NOT RUN | Physical MIDI and hosted CI | Physical-controller behavior and device latency are M6 checks. Verify hosted CI on the exact published candidate. |

## M4 unused-audio cleanup candidate 0.8.0

Tested December 4–5, 2026 from the local 0.7.0 working tree on `main` at `d08490f337be415d9a5c7eb032212cfa7add6017`. Checks used generated audio and isolated browser storage.

| Result | Check | Evidence |
|---|---|---|
| PASS | `npm test` | All 13 unit tests passed. The reference model matched independent reference counts across 400 generated create/delete operations. |
| PASS | `npm run build` with `VITE_TEST_HOOKS=1` | TypeScript and Vite passed. |
| PASS | Playwright in Chrome 158.0.8127.108 | All 33 browser tests passed. The simultaneous cleanup case also passed six consecutive runs with two workers. |
| PASS | Playwright in Edge 158.0.4370.61 | All 13 storage tests passed. |
| PASS | Shared sources and workspace recovery | Removing one shared card preserved its source. Collection removed the approved orphan and kept sources referenced only by the previous workspace. Restored audio played successfully. |
| PASS | Cleanup confirmation and browser coordination | Standard Save and a dismissed cleanup prompt kept the source inventory intact. Two simultaneous save-and-clean requests deferred cleanup until the other tab closed. A browser without Web Locks could still save its project. |
| PASS | Playback and transaction safety | Cleanup deferred for both playing and paused sounds. Deleting a playing card stopped its voice. A simulated interruption on the second deletion rolled back the first, and retry removed both orphans. |
| NOT RUN | Hosted CI | Verify the exact 0.8.0 candidate when it reaches GitHub. |

## M4 storage and recovery candidate 0.7.0

Tested December 4, 2026 from the local 0.6.1 working tree on `main` at `d08490f337be415d9a5c7eb032212cfa7add6017`. Checks used generated audio, disposable browser storage and loopback servers.

| Result | Check | Evidence |
|---|---|---|
| PASS | `npm test` | All 11 unit tests passed, including the decoded-audio warning thresholds. |
| PASS | `npm run build` with `VITE_TEST_HOOKS=1` | TypeScript and Vite passed. |
| PASS | Playwright in Chrome 158.0.8127.89 | All 28 browser tests passed, including the earlier sampler, canvas and project compatibility checks. |
| PASS | Playwright in Edge 158.0.4370.61 | All 8 storage tests passed. |
| PASS | Repeated project opening and concurrent imports | Five opens kept two stored sources for two distinct payloads. Two simultaneous tabs importing identical audio wrote one source record. |
| PASS | Legacy IDs and independent cards | First load hashed and materialized a legacy File-backed source without changing its ID. A matching WAV with a different filename reused that ID, while the cards kept independent rates and names. |
| PASS | Unsaved changes and recovery | Dismissing the prompt kept the current workspace in use. Accepting retained its unsaved layout and settings, and Restore previous workspace brought them back after reload. |
| PASS | Failed opens and transaction rollback | Invalid audio and a simulated quota failure left both workspace records and the source inventory intact, including after reload. |
| PASS | Browser storage and size prompts | Both browser permission outcomes were exercised with controlled responses. Declining a generated ten-minute stereo WAV left the source inventory empty. |
| PASS | Browser restart and clearing site data | A fresh Chrome process using the same disposable profile recovered the previous canvas and an unsaved rate change. Clearing IndexedDB for that test origin removed the two slots. The portable archive reopened afterward. |
| NOT RUN | Source collection and hosted CI | Automatic collection is still open. Verify hosted CI on the exact candidate when it reaches GitHub. |

## M3 canvas candidate 0.6.1

Tested December 4, 2026 from the local 0.6.0 working tree on `main` at `d08490f337be415d9a5c7eb032212cfa7add6017`. The browser fixture opens a portable project with three cards and a shared synthetic WAV.

| Result | Check | Evidence |
|---|---|---|
| PASS | `npm test` | All 8 unit tests passed. |
| PASS | `npm run build` with `VITE_TEST_HOOKS=1` | TypeScript and Vite passed. The Chrome suite checked that the production bundle excludes the hooks. |
| PASS | Playwright in Chrome 158.0.8127.89 | All 20 browser tests passed, including the sampler, playhead and project compatibility regressions. |
| PASS | Playwright in Edge 158.0.4370.61 | All 5 canvas tests passed. |
| PASS | Canvas symbol contrast | The visible controls and MiniMap met the 3:1 threshold using their computed foreground and background colors. |
| PASS | Selection and movement | A left-drag on the empty canvas drew the rectangle and selected partially intersecting cards. Selected cards moved by the same delta, and dragging the unselected card moved it independently. |
| PASS | Viewport movement and navigation | A middle drag on open canvas panned without changing selection. The zoom controls, Fit View and MiniMap pan and zoom responded. |
| FAIL on 0.6.0, PASS on 0.6.1 | Card controls versus canvas gestures | In 0.6.0 a middle drag on Rate panned the canvas, a middle drag on the waveform changed the selected region, and the wheel over the waveform zoomed the canvas. All three stopped in 0.6.1. Left-button waveform edits, sliders and transport continued to work. |
| NOT RUN | Physical-mouse feel and hosted CI | Try the canvas gestures with a real mouse. Verify GitHub Actions for the exact candidate when a hosted run is available. |

React Flow 12.12.1 uses `selectionOnDrag`, numbered `panOnDrag` buttons and the `nodrag`, `nopan` and `nowheel` classes. Its middle-button handler for canvas nodes runs ahead of the `nopan` filter, so this candidate also intercepts middle-button pointer-down on the card’s controls.

## Waveform playhead candidate 0.6.0

Tested December 4, 2026 from the local 0.5.2 working tree on `main` at `d08490f337be415d9a5c7eb032212cfa7add6017`. This candidate adds the waveform playhead during the current development work. Listening and normal-use acceptance for the sampler are still open.

| Result | Check | Evidence |
|---|---|---|
| PASS | `npm test` | All 8 unit tests passed. |
| PASS | `npm run build` with `VITE_TEST_HOOKS=1` | TypeScript and Vite passed. The production check confirmed the bundle excludes the hooks. |
| PASS | Playwright in Chrome 158.0.8127.89 | All 15 browser tests passed, including the 0.3.0 baseline regressions and the new playhead checks. |
| PASS | Playwright in Edge 158.0.4370.61 | All 10 sampler tests passed. |
| PASS | Visual playback state | The position advanced on Play, stayed put over multiple frames on Pause, resumed and cleared on Stop and natural One-Shot completion. The marker left pointer events to the waveform controls. |
| PASS | Two simultaneous playheads | Both stayed within their own regions. The faster cursor wrapped repeatedly, and the measured cursor rates tracked 2× and 0.5×. |
| NOT RUN | Human listening and hosted CI | Human listening and normal use need confirmation with representative audio. Track CI on the exact candidate once it reaches GitHub. |

## M2 sampler candidate 0.5.2

Tested December 4, 2026 against the working-tree candidate based on `d08490f337be415d9a5c7eb032212cfa7add6017` on `main`. The test environment was Windows with Node 24.15.0, Vite 8.3.7, Playwright 1.65.2 and isolated local browser storage. The test audio came from the generated three-tone WAV.

| Result | Check | Evidence |
|---|---|---|
| PASS | `npm test` | 8 tests passed, including source-time playback planning and playhead wrapping. |
| PASS | `npm run build` with `VITE_TEST_HOOKS=1` | TypeScript and Vite passed. The Chrome production-asset check confirmed the hook stayed out of the bundle. |
| PASS | Playwright in Chrome 158.0.8127.89 | All 13 browser tests passed, including the 0.3.0 baseline regressions and 8 sampler tests. |
| PASS | Playwright in Edge 158.0.4370.61 | All 8 sampler tests passed. |
| PASS | Region interaction and accessibility | Drag selection, both handles, clamping outside the waveform, minimum length, readout and keyboard changes passed. Start and End report seconds through `aria-valuetext`. |
| PASS | Selected One-Shot and Loop audio | One-Shot played only the middle tone at 0.5×, 1× and 2×. Its last signal was within 3 ms of the expected endpoint. Four loop wraps passed the offline threshold of 0.09 for adjacent-sample jumps near each seam. The largest jump in the repaired listening sample was 0.00123 at unity gain. |
| PASS | Transport, independent instances and persistence | Both modes resumed at the held playhead. Two cards played different regions of one source. Live rate and level changes stayed independent. Both regions and their settings survived reload and portable reopen in fresh storage. |
| NOT RUN | Human listening and normal use | Listen for clicks or buzz on representative audio during One-Shot and Loop, then try editing, playing and saving a project in one normal session. |
| NOT RUN | Hosted CI for 0.5.2 | The candidate is local. Verify the exact commit when a hosted run is available. |

Before the repair, 0.5.1 played past the region at 0.5× and stopped early at 2× because both Soundthing and Tone.js scaled the duration. The test loop jumped by 0.2491 at its first wrap. The sliders lacked accessible units. The 0.5.2 repair passes the corresponding regression checks. The current automated seam test uses a generated mono tone, so listening on real material remains part of the acceptance gate.

## M1 baseline and 0.5.1 repair

Tested December 3, 2026 against the 0.5.1 working-tree candidate based on `ea55f059b288fdca3c2f5474561761548f4835d6` on `main`. The accepted baseline is 0.3.0 at `30292c3e1931906addb8e274dae7f3307f867b04`.

Local environment was Windows, Node 24.15.0, npm 11.12.1, Vite 8.3.7, and Chrome 158.0.8127.89 headless via Playwright 1.65.2. Tests ran on loopback from temporary copies using synthetic audio and isolated browser storage. Dependency installation used the npm registry and skipped package lifecycle scripts locally.

| Result | Check | Evidence |
|---|---|---|
| PASS | `npm run typecheck` | The application and test hook typechecked. |
| PASS | `npm test` | All 5 unit tests passed. They cover tone and click fixture generation, archive round-trip, shared audio deduplication within the archive, missing sources, and malformed archives. |
| PASS | `npm run build` with `VITE_TEST_HOOKS=1` | Production build succeeded. Vite reported its asset-size warning for the main JavaScript chunk. |
| PASS | `npm run test:e2e` with `PLAYWRIGHT_CHROMIUM_EXECUTABLE` set to installed Chrome | All 5 browser tests passed. They checked the three generated tones and silence after playback, offline audio rendering, the 0.3.0 archive and legacy defaults, three concurrent voices, local restore with settings and positions, portable reopen in new browser storage, and the absence of hooks from production assets. |
| FAIL on 0.5.0, PASS on 0.5.1 | Rename a disk-backed WAV after import, then save, reload and reopen | With 0.5.0 playback continued from the decoded buffer, but Save project failed because Chrome could no longer read the original file. 0.5.1 persists a blob made from copied bytes. The same regression flow then saved a playable archive and restored it in fresh browser storage. Existing path-backed storage records are outside this repair. |
| PASS | Hosted GitHub Actions for 0.5.1 | [Build run 47268944211](https://github.com/KRMRGold/soundThing/actions/runs/47268944211) succeeded for `d08490f337be415d9a5c7eb032212cfa7add6017`. |
| NOT RUN | Full sampler/canvas acceptance and human checks | M2/M3 still cover region playback, gestures, physical mouse feel and subjective listening. Separate Chrome storage was exercised locally. Edge, another device and a clean-machine browser run remain open. |

## Golden 0.3.0 archive

`tests/fixtures/baseline-0.3.0.soundthing` was generated by building the accepted source commit and downloading the project from its **Save project** button in Chrome. That commit has no lockfile. The build used the dependency versions locked by the current checkout, which has the same original dependency declarations.

The input was a generated 2-second 440 Hz mono WAV. The app exported two sound things sharing that one source. The original has rate `1.25`, level `-9 dB` and Loop on. The duplicate keeps the default settings. The archive includes the embedded WAV and the original 0.3.0 manifest shape with no sample-region fields.

SHA-256 `3f7f8d35d5ceb433c3b2bf4f8f894ad5aaf65ee0f870d45fad3c2a9b4cfe80dc`

## Local performance baseline

In headless Chrome at 1440 × 1000, a scripted middle-button pan yielded a median frame interval of 6.1 ms for both 20 and 50 cards. The 95th percentile was 6.2 ms at 20 cards and 18.2 ms at 50 cards in the recorded run. The cards shared one audio source. These host-specific figures are starting measurements for comparison.

Three direct Web Audio decode runs on a 60-second mono PCM WAV took 92, 112 and 119 ms. The input file was 2.88 MB and the decoded mono sample payload was 11.52 MB at 48 kHz. Total browser memory and app import and storage overhead were outside the measurement.

## Milestone status

The local M1 checks and hosted CI passed for 0.5.1. The local and hosted tag inventories were empty on December 4. For M2, the automated sampler checks passed locally for 0.5.2. Listening, normal use and hosted CI for that candidate still need evidence before canvas acceptance work starts.
