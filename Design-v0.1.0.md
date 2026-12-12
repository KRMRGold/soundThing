# Soundthing: Initial Design v0.2.3

- **Artifact:** Initial design
- **Version:** 0.2.3
- **Status:** Living design document; prototype 0.3.0 accepted baseline; candidate 0.4.1 sampler changes user-confirmed as improved; candidate 0.5.0 canvas interaction changes implemented, verification pending
- **Development workflow:** [Development State Machine Workflow v1.6.0](https://github.com/KRMRGold/Meta-Modules/blob/main/workflows/Development-State-Machine-Workflow.md)
- **Workflow adoption:** Soundthing initially adopted workflow v1.6.0. It follows the current canonical version by default; this records the starting point, not a permanent version pin.
- **Collaboration guidance:** The applicable [Meta-Modules](https://github.com/KRMRGold/Meta-Modules) are summarized in Section 11.

## 1. Vision

Soundthing is an instrument-centered music creation environment built around an infinite spatial canvas rather than a conventional timeline-first DAW.

Sound things are self-contained, independently playable musical objects. Each sound thing is its own instrument or sound-making unit, with its own playback behavior, controls, and optional processing. Users can play them individually or in combination.

The canvas is the shared spatial workspace where sound things live. It provides a place to create, arrange, select, inspect, and interact with them; it is not itself the instrument, and it is not a conventional timeline. A sound thing remains an independent playable object wherever it is positioned on the canvas.

The goal is not to recreate an existing DAW feature for feature. Soundthing draws inspiration from the immediacy of DJ stations and instruments, the creative depth and routing of Ableton Live and Reason, the sample-focused workflows of Renoise, and the sequencing and production flexibility of FL Studio. It should bring these ideas together in a spatial, approachable interface that is easy to begin using and reveals deeper capabilities as users need them.

### Live-looping workflow

SoundThing should feel like an instrument you can sit down and play. The core experience is a flexible multilooper. Record or bring in a sound, loop it, and build new layers while the rest keep playing. Let each loop use its own length and choose whether it plays freely or follows the shared clock. Add loops as the performance needs them, with practical limits guided by audio stability and available resources.

Use DAW-style waveform editing, slicing, and effects when they help shape a loop during a session. Use the canvas to keep loops, instruments, and their connections within reach. Keep the basic record, play, and layer workflow quick, with deeper controls available as the session grows.

The [KeyStep Pro](https://www.arturia.com/products/hybrid-synths/keystep-pro/overview) is a reference for hands-on sequencing. Independent MIDI and drum patterns, quick pattern changes, and scenes are directions to explore alongside audio looping.

A good design check is whether a player can lay down a rhythm, bring in a second loop of a different length, play a part over both, and change one layer while the others keep going.

## 2. Workstation and Infinite Canvas

- The canvas is the shared spatial workspace in which sound things live.
- Each sound thing is an independent, playable entity with its own controls and playback behavior.
- A sound thing can be played, stopped, and configured on its own, and multiple sound things can play simultaneously.
- The canvas provides the context for creating, arranging, selecting, inspecting, and accessing sound things.
- Moving or arranging a sound thing on the canvas does not, by itself, change its musical behavior.
- Related sound things remain visually independent by default; users can inspect relationships and navigate between related objects when needed.
- Sound things can be connected with visible wires to establish relationships such as synchronization, audio routing, sidechains, or control/parameter links.
- Connections should communicate what they carry; audio, sync, and modulation/control links should be distinguishable rather than treated as one ambiguous kind of wire.
- Workstation-level controls may coordinate multiple sound things without replacing their individual controls or settings.
- Processing and routing relationships should be visible on the canvas while remaining understandable at a glance.

The canvas is not a timeline and is not itself the instrument. Musical sound is produced by the sound things and their connected processing/modulation components; the canvas is the spatial environment that holds and organizes them.

### Future collapsible workspace panels

Small **Files** and **Settings** buttons in the toolbar open panels from the left and right edges, respectively. Each panel opens independently and takes zero canvas width when closed.

- **Files (left)** is a sample browser inspired by Renoise and F-2. Choose a folder and browse it in a readable list with a visible path and easy access to parent folders. Drag an audio file from the folder onto the canvas to create a sound card. Drag a selected waveform region from a card into the open folder to save it as a new audio file.
- **Settings (right)** holds theme controls and device setup. Choose a MIDI controller and test it with visible input feedback. Choose a microphone or audio input and check its signal with a level meter.

## 3. Sound Things

A sound thing is a playable sound object with its own configuration and behavior. It is created by dragging an audio file from a folder or file manager onto the canvas. The file can be dragged in from outside the visible application/canvas; dropping it creates a sound thing on the canvas.

A newly created sound thing can be used as an instrument, a loop, or another kind of sound-making object. The imported audio is the starting material, not a fixed instrument category. Its playback mode and configuration determine how it is used.

Examples include a looping sample, a sample played as a pitched instrument through MIDI, a sliced sample mapped to drum pads, a waveform-based instrument, or a recorded/live-looped sound.

A sound thing has its own identity, playback behavior, controls, and configuration. Multiple sound things can reference one shared audio source while keeping their own independent settings.

### Future instrument-style card presentation

- Favor compact, approximately square sound cards that feel like playable hardware instruments or modular rack units rather than long forms.
- Keep important performance controls visible and directly accessible; use rotary knobs instead of sliders where they suit the parameter, while retaining readable values, precise input and accessible keyboard operation. Keep waveform editing and other controls in the form best suited to their purpose.
- Aim for consistent visual and interaction conventions across sample cards, instruments, drum racks and effects. Use expandable detail for secondary or advanced controls rather than crowding the main surface.
- Functionality and reliable audio behavior come first. Defer the comprehensive card redesign until the main instrument capabilities and controls are sufficiently mature. Keep parameter values, ranges, units and audio behavior independent of their presentation so the later redesign can reuse existing functionality without rewriting the audio engine.
- Exact dimensions, appearance, and control arrangements remain open for experimentation. Reason's hardware-inspired racks and physical samplers are useful visual/interaction references, not requirements for copying their layouts.

### Discoverability through use

User feedback: the current overdub and region controls are difficult to understand from seeing and using the cards. Treat usability and discoverability as ongoing functional requirements, not as visual polish deferred until the hardware-inspired redesign. A user should be able to learn the core workflow by interacting with it, without reading a manual.

- Make overdubbing visibly mean adding audio over an existing recording. Identify the destination and recording source, indicate ready, armed, recording, and completed states, and make the latest layer reversible. Preserve loop-boundary recording behavior in Loop mode; support One-Shot overdubbing over one playback pass as a future enhancement, with clear start/end behavior. Verify both modes and cancellation/undo.
- Distinguish the selected waveform range from the sequential clips of a combined sound card and from simultaneous overdub layers. Prefer concrete labels such as “Zoom to selection”, “Drag audio”, “3 clips”, “Record from”, and “Undo last layer” where they accurately describe the action. These are provisional UI labels, not persisted-schema changes.
- Keep the main controls understandable at a glance. Use concise contextual help, accessible tooltips or focusable explanations, and feedback at the point of interaction; do not add permanent instructional clutter. A user should not need to guess why an action is unavailable or whether a recording has started.
- Check the interface by attempting realistic tasks without reading documentation: select and play part of a waveform, combine clips sequentially, add an overdub layer from another card, undo it, and export audio. Confirm that the controls and outcomes are recognizable with minimal explanation. Automated state/behavior checks complement rather than replace normal-use feedback.

## 4. Audio Sources and Sampler Foundation

The sampler is the initial foundation for loading, recording, and manipulating audio.

An audio source is the underlying audio asset; it is distinct from the sound things that use it. Importing an audio file creates or registers a managed source that sound things can reference. If the original file is later moved or deleted from its folder, the imported source must remain available to sound things that already use it. A source must also remain available while it is actively in use. Removing one sound thing must not invalidate other sound things that reference the same source.

Multiple sound things can therefore share one underlying audio source without duplicating the audio unnecessarily. Their playback modes, slice maps, controls, and processing configurations remain independent.

A sound source can be used in different ways:
- Normal sample playback and looping.
- Pitched playback controlled by MIDI.
- Slicing and triggering individual regions.
- Mapping slices to a drum rack.
- Using waveform data as the basis of an instrument.

These are different uses of audio, not necessarily separate foundational instrument types. Optional effects, plugins, and specialized processing can extend them.

The initial design should establish a useful sampler and source-management foundation before expanding into more complex instrument types.

### Future reverse playback

Provide a directly accessible Reverse toggle on applicable sound cards, initially sample cards, for non-destructive backward playback of the selected audio region in both One-Shot and Loop modes. Evaluate support for note-triggered instruments and individual drum pads as their playback models permit.

Playback direction belongs to the individual card or pad, not the shared audio source. Preserve independent forward/reverse variants, correct region boundaries and playhead direction, and direction settings across undo/redo and project save/open. Older projects default to forward playback. Evaluate direction changes during playback for predictable behavior and audible discontinuities; do not require the later hardware-style UI redesign before implementing reverse playback.

## 5. Transformations, Variations, and Independent Objects

Modifying or transforming a sound thing can create a new sound thing while preserving the original. This is a central iteration workflow: users can branch into different sounds, settings, or instrument treatments without losing the earlier version.

For example, a user can create a loop from an imported sound, make a pitched instrument from the same source, and then create a sliced/drum-rack version. Each resulting sound thing remains independently configurable, while all can reference the same underlying audio source where appropriate.

Creating a variation should not automatically duplicate the underlying audio data. It creates a new sound thing/configuration that can continue referencing the shared source. A transformation that genuinely renders or edits audio may create a new audio source, but should preserve the source and sound thing it came from.

The system should distinguish between:
- Creating a new sound thing or variation.
- Creating or rendering a new audio source.
- Editing the underlying audio data.
- Editing an object's playback, slice, or processing configuration.

The default iteration behavior is non-destructive: create a new sound thing and keep the original. The exact UI for choosing other behaviors can be designed later.

## 6. Slicing and Drum Racks

Slicing and drum racks should follow the established interaction concepts and expected behavior of their Ableton Live and Bitwig Studio counterparts, rather than introducing unfamiliar alternatives without a clear reason.

- A sample can be sliced into regions and used as individually playable triggers.
- A sliced/drum-rack result is its own sound thing, separate from the original.
- The rack exposes slices as pads/triggers that can be played and configured independently.
- Slice definitions should reference the shared audio source where practical, rather than destructively cutting or unnecessarily duplicating the audio.
- The original sound thing and source remain available for further iteration.

The exact feature parity, controls, and mapping details should be investigated against the relevant Ableton and Bitwig workflows before implementation.

## 7. Modular Effects, Routing, Automation, and LFOs

Effects are modular components that can be connected beneath a sound thing, forming a visible processing rack. The rack belongs to that sound thing's signal path and can be expanded as needed. Effects such as reverb, delay, distortion, filtering, and dynamics are examples; they should not be permanently built into every sound thing.

The modular approach should also allow sound things to be wired to one another. Connections can support different purposes, including:
- **Audio routing:** sending one sound thing's output into another path or destination.
- **Sidechains:** using one sound thing's signal to influence processing on another, such as a compressor.
- **Synchronization:** sharing timing or transport-related signals.
- **Control links:** allowing one sound thing or control to influence another sound thing's volume or other parameters.

These connection types should have clear visual identities and understandable behavior. A wire should make it apparent what is connected and what kind of relationship it creates. The exact routing model, connection rules, and signal-flow representation remain to be designed.

Automation and LFOs are also part of the creative system:
- **Automation** allows parameter values to change over time according to an editable pattern or recorded movement.
- **LFOs** provide repeating modulation that can influence parameters such as volume, filter cutoff, pitch, pan, or effect settings.
- Modulation sources should be connectable to compatible controls on sound things and effect modules, rather than being limited to one fixed destination.

The aim is to make these capabilities composable and visually understandable without forcing new users to confront a complex modular system immediately. Basic sound things should work on their own; racks, wires, automation, and modulation can be introduced progressively when the user wants more control.

Third-party plugin support, including VST compatibility, is a possible future capability. Its feasibility depends on the selected runtime and audio architecture, so it is not an established requirement for the first prototype.

### Future convolution reverb

If SoundThing develops its own reverb device, prefer convolution reverb as the initial reverb approach. An impulse response (IR) is audio used as the convolution kernel; it may represent a real acoustic space or be an arbitrary sound for creative processing.

- Provide a useful bundled collection of impulse responses with appropriate redistribution rights, covering conventional spaces and experimental textures.
- Let users import their own audio as an IR. Aim to support using an existing SoundThing audio source or selected waveform region, including recorded or generated sounds, without requiring external export and reimport.
- Integrate reverb as a modular effect using the existing audio-routing direction rather than hardcoding it into every sound card. Evaluate the native Web Audio `ConvolverNode` ([API reference](https://developer.mozilla.org/en-US/docs/Web/API/ConvolverNode)) before considering custom convolution DSP.
- Proposed controls include wet/dry mix, bypass, pre-delay, output level, filtering and IR decay/length shaping. Reverse and stretch are optional later creative extensions; the final control set should follow practical musical use.
- Store custom IR assets using the managed-source and portable project model; keep referenced audio available through save/open, recovery and cleanup. Do not modify the original source when shaping an IR.
- Future acceptance checks: built-in and custom IRs produce audible processing; bypass and mix behave predictably; multiple routed sounds work without unexpected clipping or interruption; replacing an IR and saving/reopening a project preserve the intended settings and audio. Evaluate long IR resource usage and audio stability before acceptance.

This is a deferred design requirement, not a commitment to implement reverb immediately or a claim that any reverb device currently exists.

## 8. Shared Sources, Relationships, and Provenance

Sound things should appear independent on the canvas unless the user chooses to inspect their relationships. Their shared audio source is a separate managed asset that can be referenced by multiple sound things.

Importing an audio file should make its audio available inside the workspace, so later moving or deleting the original file outside Soundthing does not break existing sound things. The source should remain retained while at least one sound thing references it or an active operation is using it. Source cleanup and deletion rules should avoid dangling references; the precise storage and garbage-collection mechanism remains an implementation decision.

Relationship information belongs primarily in metadata. It can record:
- The shared audio source and its stable identity.
- The sound thing or operation that first imported or used it, where relevant.
- The transformation that created an object.
- Relevant creation and configuration settings.
- Other sound things that reference the same source.
- A way to navigate between related objects.

This provenance should help users understand where a sound came from without cluttering the canvas with permanent connection lines. Sharing an audio source does not mean sharing playback settings or automatically propagating edits between sound things.

## 9. Master Tempo and Synchronization

Master tempo and master synchronization work as their names imply: the workstation provides a shared tempo reference and synchronization behavior for sound things that participate in it. Individual sound things can retain their own original tempo and playback characteristics while being synchronized to the workstation.

Each sound thing should visibly mark its original tempo. This marker preserves the source's tempo as a reference even when the sound thing is currently following master tempo or another synchronized playback rate. The marker is informational; it should not be confused with the current effective playback tempo.

The design should distinguish between:
- **Original tempo:** the tempo associated with the sound thing's source or initial analysis/configuration, shown by a persistent marker.
- **Master tempo:** the workstation-wide tempo reference.
- **Effective playback tempo:** the tempo at which the sound thing is currently playing after synchronization is applied.

Synchronization must account for more than matching BPM. Loop length, start position, rhythmic phase, and playback behavior may also affect alignment.

### DJ-style beatmatching without a timeline

**Design principle: synchronization is a relationship between sound objects, not a constraint imposed by the workspace.** The canvas remains a freeform collection of playable objects. A musical clock provides timing without requiring a visible arrangement timeline, and moving cards does not change their musical timing. A user can experiment with two or more cards independently, bring their beats together while playing, and separate them again.

Build on the existing master BPM, original BPM/manual tap tempo, Repitch, shared phase and Now/Beat/Bar launch controls documented in the README and maintenance guide. The following extensions are future design requirements, not claims of implementation:

- Provide a directly accessible effective BPM control (preferably a rotary knob with precise numeric input) on rhythmic sample cards. BPM and playback rate should be two representations of the same speed relationship in repitch mode: effective BPM = original BPM × playback rate. Do not introduce competing speed controls. Preserve the original BPM as a separate editable reference; allow manual/tap entry, and consider automatic BPM detection later. Non-rhythmic sounds need not have a meaningful BPM.
- Offer freeform loop selection and musical lengths in beats or bars. For a properly trimmed loop with a known beat count, its original BPM can be derived from its duration. Provide an editable beat origin/phase reference or lightweight beatgrid so matching tempo does not mistakenly imply matching beat positions. Preserve freeform selection and intentional rhythmic offsets.
- Distinguish **Match BPM** (match another card or the master without imposing phase lock), **Align Beats** (align rhythmic phase to a selected reference, including when cards are already playing), and **Link Sync** (maintain the chosen timing relationship as the reference changes). Consider temporary forward/backward nudging and beat/bar-quantized launch or alignment. Avoid unexpected restarts, audible clicks or disruptive changes; evaluate phase-preserving transitions in use.
- Support independent/free playback, existing master synchronization, and future card-to-card synchronization. A card can follow a chosen reference card; independently timed groups may coexist. A persistent link should clearly identify its reference and be easy to remove without stopping other sounds. Prefer a simple selection or card control, with inspectable optional sync wires distinct from audio routing. Keep unlinked cards independent; define safe handling of cycles, reference deletion, pause/stop, and relinking before implementation.
- Preserve intentional speed/pitch coupling through Repitch; offer optional pitch-preserving tempo changes (key/pitch lock) later, after evaluating the existing time-stretch research in the technical decisions record. Automatic beat detection and more elaborate beatgrids are enhancements, not prerequisites for basic manual beatmatching.
- Keep these controls discoverable during performance and independent of the later hardware-inspired card redesign. Save persistent tempo/beat metadata and sync relationships with the project, support undo where appropriate, and preserve existing projects and free playback.

**Performance acceptance scenario:** Start two correctly trimmed loops at different tempos and phases. Adjust the second card independently; match its BPM to the first, then align their beats without using a timeline. Verify repeated loop boundaries stay aligned even when loop lengths differ by whole beats; link them and change the reference tempo; unlink and adjust one card without changing the other. Confirm a third independent sound is unaffected, moving cards does not change timing, and existing master sync, quantized starts, save/open and free playback still work. Check audible transition quality and timing stability, not just displayed BPM.

Suggested order: expose manual per-card effective BPM using the existing rate model; add beat-length/phase controls and manual alignment; extend the existing clock to optional card references and persistent sync groups; evaluate pitch-preserving stretch and automatic BPM/beat detection later. Exact controls, timing algorithms and scheduling remain implementation decisions informed by practical play.

## 10. Technology Stack

### Initial prototype stack

The first playable-canvas prototype uses this stack as a working candidate. It is a scoped implementation choice, not a permanent commitment for the complete workstation.

- **Web Audio API:** native audio decoding and browser audio foundation.
- **Tone.js:** independent sample players and playback controls. The prototype decodes an imported source once, wraps the decoded buffer in a shared `ToneAudioBuffer`, and creates separate `Tone.Player` instances for sound things that reference it.
- **React + TypeScript:** interface and typed separation between canvas objects, source records, and audio operations.
- **React Flow (`@xyflow/react`):** spatial viewport, pan/zoom, node movement, and custom sound-thing nodes. It owns visual graph state, not audio routing or the audio engine.
- **Vite:** development server and production build.
- **IndexedDB:** local working storage for imported audio blobs and saved workspace configuration.
- **Portable project files:** versioned `.soundthing` ZIP archives containing a manifest, workspace configuration, and the audio assets referenced by that workspace.
- **Tauri:** deferred until desktop-specific capabilities justify it.

The current prototype has been exercised in a browser for core playback, simultaneous playback of multiple sound things, independent settings, local workspace save/restore, and portable project-file save/open. The user confirmed that the `.soundthing` project restores its state and audio in both the original browser and a separate Chrome profile with independent browser storage. They also confirmed that imported audio remains playable after moving or renaming the original external file, that three to five sound things can play simultaneously, and that duplicated sound things sharing a source can play alongside sound things using different sources. These checks pass in the tested browser environment. Opening the project on another device and suitability for the complete routing/modulation architecture remain unverified.

### Audio architecture boundary

The application owns sound-thing identity, source references, independent sampler configuration, and workspace persistence. The audio layer owns decoded buffers and player instances. Multiple players may reference the same decoded source while retaining independent playback rate, loop mode, sample region, loop boundaries, and level settings. Sample and loop positions are stored in seconds relative to the original source; the source audio itself remains unchanged.

The canvas and audio engine must remain separate. React Flow edges or node state must not become the authority for audio routing, synchronization, or modulation. Those relationships will need an explicit audio/control graph when those capabilities are designed.

### Storage and project-file model

IndexedDB stores the browser's working copy: imported audio blobs and the current workspace configuration. The explicit **Save project** action also downloads a self-contained `.soundthing` archive. The archive is ZIP-based and contains a versioned JSON manifest plus the audio assets referenced by the workspace; it does not depend on the original external files or the browser's local database.

**Open project** validates the archive and asks before replacing unsaved edits. One transaction imports the audio, saves the outgoing canvas in a previous-workspace slot, and makes the new canvas current. **Restore previous workspace** swaps the two workspaces. The downloaded project file remains the portable backup and transfer format. The project manifest has an explicit format version for migrations.

The user confirmed that byte-identical audio should reuse a stored source. New audio gets an opaque source ID, and later matching imports reuse it by SHA-256. Existing references keep their original IDs. Each sound thing retains independent settings. **Save and clean unused audio** protects the current and previous workspace references and asks before removing unused browser audio. OPFS evaluation remains future work.

### Deferred technologies

- **AudioWorklet:** use for custom real-time processing when requirements justify it.
- **PixiJS or another GPU-oriented renderer:** investigate only if the node-based canvas reaches rendering limits or needs substantially richer visual scenes.
- **Tauri:** evaluate for desktop packaging after browser-first behavior is validated.
- **Plugin formats:** remain a future architecture question, not a first-prototype requirement.

### Stack decision principles

- Prefer established audio technologies where they meet the requirements.
- Keep the audio engine conceptually separate from the interface.
- Build custom functionality where Soundthing's interaction model genuinely requires it.
- Validate runtime behavior and performance before treating the stack as accepted.
- Introduce dependencies only when they solve a defined problem.

### Technical validation questions

1. Do the candidate audio libraries support the required playback, routing, modulation, and synchronization behaviors?
2. How can multiple independent sound things play simultaneously without timing drift or unnecessary resource use?
3. What audio graph and parameter-control architecture can support modular effect chains, inter-object routing, sidechains, automation, and LFOs?
3. How should imported audio sources be stored and retained when original external files are moved or deleted?
4. How should source references be tracked so cleanup never removes audio still used by a sound thing or active operation?
5. How should sound thing variations preserve configuration history while sharing source audio?
6. Which canvas rendering approach best supports the expected number of sound things?
7. What is required for reliable recording, persistence, and audio asset management?
8. Which plugin formats, if any, are practical in the browser, desktop wrapper, or both?

## 11. Project Workflow and Collaboration Guidance

### Development workflow

Soundthing uses the reusable [Development State Machine Workflow](https://github.com/KRMRGold/Meta-Modules/blob/main/workflows/Development-State-Machine-Workflow.md), initially adopted at v1.6.0. The workflow governs how ideas are refined, scope and acceptance criteria are agreed, implementation candidates are created, and changes are inspected and verified.

The workflow remains canonical in Meta-Modules rather than being copied into this design. Soundthing follows its current version by default. Git history preserves earlier revisions; the initial adoption version above is provenance, not a permanent pin.

Apply the workflow proportionately:
- Keep design decisions, proposals, assumptions, and open questions distinguishable.
- Investigate established solutions before committing to custom technology or architecture.
- Define observable acceptance criteria before treating an implementation candidate as ready.
- Preserve the last accepted working state while evaluating changes.
- Inspect and test actual behavior; report checks as passed, failed, blocked, or not run based on evidence.
- Update project records from verified results, and keep living documents at one stable path.

### Meta-Modules in use

The project uses the following guidance from the [Meta-Modules repository](https://github.com/KRMRGold/Meta-Modules). These are the active collaboration modules for Soundthing; the list is intentionally consolidated here rather than repeating links to each module.

- **PAFC (Prior-Art-First Collaboration):** investigate terminology, existing tools, standards, and established approaches before inventing; recommend reuse or adaptation where appropriate while preserving worthwhile experimentation.
- **Intent & Clarity:** understand the actual goal, make useful recommendations, and ask focused questions only when ambiguity could materially change the result.
- **Discovery & Exploration:** surface relevant concepts, tools, techniques, and possibilities without derailing the project or taking over its direction.
- **Capability & Agency:** make practical progress while keeping the user's goals, creative ownership, and decisions central.
- **Testing & Verification:** derive meaningful tests from acceptance criteria, inspect existing test infrastructure before adding dependencies, and verify behavior at appropriate levels.
- **Tool Use and Consent Boundaries:** respect the project's tool restrictions and obtain any required permission before using a restricted capability.

These modules guide collaboration; they do not replace Soundthing's design decisions or the development workflow. Add other specialized modules only when a concrete project need justifies them.

### Applying the workflow to Soundthing

An initial prototype should validate a small but meaningful part of the interaction model. A useful first slice is:

1. Drag an audio file from a folder/file manager onto the canvas to create a sound thing.
2. Play and stop it using its own controls.
3. Create a second sound thing or variation that references the same managed audio source.
4. Change the second object's playback settings without unintentionally changing the first.
5. Move or delete the original external file and verify that imported sound things still work.
6. Save and reopen the workspace while preserving the shared source, both objects, and their independent configurations.

This validates drag-to-create, managed source retention, independent sound things, and persistence without requiring the full sampler, drum rack, plugin system, or synchronization engine.

Acceptance criteria should be agreed before an implementation candidate is evaluated. Testing should include actual audio playback and persistence where the runtime permits; checks that cannot be run must be identified as unverified rather than assumed to pass.

## 12. Design Principles

- **Instrument-centered:** Sound things are playable objects, not merely clips on a timeline.
- **Spatial:** The canvas is an active workspace for making music.
- **Independent by default:** Related objects do not unexpectedly share behavior or edits.
- **Non-destructive iteration:** Creating a variation preserves the original sound thing; shared audio sources remain available while referenced or actively used.
- **Drag-to-create:** Dropping an audio file onto the canvas creates a sound thing that can be shaped into different kinds of sound-making objects.
- **Inspectable:** Users can discover how an object works and where it came from.
- **Modular:** Effects, routing, automation, and modulation can be connected and combined as needed.
- **Progressive disclosure:** The basic experience stays approachable; advanced routing and modulation are introduced when useful rather than shown all at once.
- **Extensible:** Optional effects and new playback capabilities can be added without making every object needlessly complex.
- **Progressive:** Begin with a useful core and expand as real needs emerge.
- **Validated:** Architecture and implementation choices are tested against the intended musical experience.

## 13. Initial Scope

The first prototype validates the core interaction model, not a complete DAW.

### Prototype candidate 0.3.0

A first implementation candidate now exists in the repository. It includes:
- A spatial canvas with pan, zoom, and movable sound-thing nodes.
- Audio import through file selection or drag-and-drop onto the canvas.
- Waveform previews derived from decoded audio.
- Individual Play/Pause/Resume/Stop, Loop, playback-rate, and level controls; playback settings can be adjusted while a sound thing is playing.
- Creation of another sound thing that references the same decoded audio source while keeping its own playback settings.
- IndexedDB storage for imported audio blobs and the browser's current workspace.
- Portable `.soundthing` project files: **Save project** downloads a versioned archive containing the workspace and its referenced audio assets; **Open project** imports the archive and restores the workspace.

**Current evidence:** the TypeScript check and Vite production build passed in GitHub Actions for prototype candidate 0.2.0 at commit `11bd49369136bbb453102ad95e65f6021779dfe8`. Candidate 0.3.0 adds portable project archive save/open; its TypeScript check and Vite production build passed in GitHub Actions for commit `30292c3e1931906addb8e274dae7f3307f867b04` (run [42763305503](https://github.com/KRMRGold/soundThing/actions/runs/42763305503)). User-run browser checks confirm Play, Pause, Resume, Stop, and Loop; simultaneous playback and independent settings; local workspace save/restore; `.soundthing` save/open in the original browser and a separate Chrome profile; continued playback after moving or renaming the original external audio file; three to five simultaneous sound things; and concurrent playback of shared-source duplicates alongside sound things using different sources. All listed checks passed in the user's test environment. Cross-device portability and advanced routing/modulation architecture remain unverified.

### Candidate 0.4.1 — Sampler loop simplification

The 0.3.0 implementation remains the accepted baseline. Candidate 0.4.1 retains the sampler foundation and simplifies looping:
- Draggable waveform region selection and movable sample boundaries.
- Precise sample start/end sliders and selected-region length display.
- One-Shot and Loop playback modes.
- Loop mode repeats the complete selected sample region; separate loop-in/loop-out controls are deferred.
- Per-sound-thing sampler settings, with shared source audio left unchanged.
- Persistence of sampler settings in IndexedDB and portable project archives.
- Backward-compatible defaults for 0.3.0 workspaces and project files: the full source is selected and loop boundaries span that source.

**Candidate status:** implementation committed; TypeScript/build and browser acceptance checks are pending. Do not treat 0.4.0 as accepted until verification is complete.

**Acceptance checks for candidate 0.4.1:**
1. Drag across the waveform to select a region; drag either boundary to adjust it.
2. Confirm the selected region and its displayed length update correctly and remain within the source.
3. Play in One-Shot mode and confirm playback begins at sample start and ends at sample end.
4. Play in Loop mode and confirm the selected sample region repeats cleanly from sample start to sample end, without buzzing or unexpected offsets.
5. Pause and resume in both modes; confirm playback continues from the correct position.
6. Change playback rate and level while playing; confirm the controls remain independent.
7. Create two sound things from one source, assign different sample regions, and confirm editing one does not alter the other.
8. Save and reopen in the same browser; confirm all sampler settings persist.
9. Export and reopen a project archive; confirm all sampler settings and audio persist.
10. Open a 0.3.0 project and confirm it loads with the full source selected and existing playback settings intact.
11. Re-run the accepted 0.3.0 playback, simultaneous playback, source-retention, and portability checks as regression tests.

### First-milestone acceptance checks

<badge>PASS — user tested</badge>

1. Run the application in a supported browser.
2. Confirm Play/Pause/Resume/Stop and Loop work.
3. Confirm two sound things can play simultaneously and their settings remain independent.
4. Save the workspace, close and reopen the browser, and confirm sound things, settings, and canvas positions are restored.

<badge>PASS — user tested</badge>

5. Save a `.soundthing` project file, open it, and confirm the workspace, settings, and audio assets are restored.

<badge>PASS — user tested</badge>

6. Open the project file in a separate Chrome profile with independent browser storage; the workspace, settings, and audio restore successfully.
7. Move or rename the original external audio file and confirm the managed import remains playable.
8. Exercise three to five simultaneously playing sound things and inspect responsiveness and audio stability.
9. Test duplicated sound things sharing one source alongside sound things using different sources; playback and independent settings work together.

Independent sample-region editing and simplified One-Shot/Loop modes are introduced in candidates 0.4.0–0.4.1 and remain unverified. Adjustable loop boundaries are deferred. Seeking as a transport control, reverse, independent pitch shifting, envelopes, MIDI input, drum racks, modular effect racks, inter-object routing, automation, LFO modulation, and workstation-wide synchronization remain later capabilities.

After this foundation is verified, those broader features can be developed without cramming them into the first prototype.

## 14. Development Path

The roadmap is ordered by dependency: validate the current foundation, make sound things behave as instruments, then add shared timing and more advanced production capabilities. These are planned stages, not claims that the features already exist. Revisit priorities as real use reveals what matters most.

### Stage 1 — Validate the current foundation

<badge>PASS — user tested</badge>

- Save a `.soundthing` project, then open it in the same browser and confirm the workspace, settings, and audio assets are restored.
- Open the project file in a separate Chrome profile with independent browser storage; the workspace, settings, and audio restore successfully.
- Move or rename the original external audio file and confirm the managed import remains playable.
- Test three to five simultaneous sound things; playback remains responsive and stable.
- Test duplicated sound things sharing one source alongside sound things using different sources; concurrent playback works and settings remain independent.

These foundation checks are complete in the user's tested browser environment. Cross-device portability has not yet been tested.

### Stage 2 — Sampler foundation and playback reliability

**Candidate 0.4.1 scope:** retain sample-region editing and simplify One-Shot/Loop playback so both modes use the selected sample boundaries. Candidate 0.4.1 is implemented but is not accepted until its build and runtime checks pass.

- Treat the imported audio as an immutable, shared source asset.
- Give each sound thing independent sample start/end positions, measured in seconds relative to the source.
- Allow a user to drag across the waveform to select a region and drag either boundary to refine it; provide precise start/end controls as an accessible alternative.
- Display the selected region and its length against the full source waveform.
- Provide One-Shot and Loop modes. One-Shot plays from sample start to sample end. Loop mode repeats the complete selected sample region, from sample start to sample end.
- Preserve sample-region settings in IndexedDB and portable project archives. Legacy loop-boundary fields remain tolerated for compatibility but are no longer used by playback.
- Load older 0.3.0 project/workspace records with the entire source selected and loop boundaries spanning that source.
- Keep shared audio sources and each sound thing's sampler settings independent.
- Verify pause/resume, stop, playback-rate changes, loop boundaries derived from the selected region, and simultaneous players; repair stale callbacks and cleanup issues found during testing.
- Keep React Flow as the visual canvas only; sampler and audio state remain in the audio/application layers.

**Future sampler enhancement (outside candidate 0.4.1):** Add non-destructive reverse playback as described in Section 4, when compatible with the current playback and persistence foundation. Verify one-shot and loop boundaries, playhead direction, shared-source independence and save/open behavior.

### Candidate 0.5.0 — Canvas selection and navigation

**Scope:** make canvas controls easier to distinguish and establish predictable mouse gestures for arranging sound things.

- Give the MiniMap and React Flow zoom/control buttons dark, contrasting backgrounds instead of the default white/light appearance.
- Left-drag on empty canvas space draws a selection rectangle. Sound things intersecting the rectangle are selected.
- Left-drag a selected sound thing to move it; when multiple sound things are selected, move them together.
- Middle-drag pans the canvas without changing the selection.
- Preserve normal interaction with controls inside each sound thing; those controls must not initiate node dragging or box selection.
- Keep React Flow responsible for canvas selection and navigation; do not introduce a separate canvas gesture engine.

**Acceptance checks for candidate 0.5.0:**
1. Confirm MiniMap and zoom/control buttons have visible dark backgrounds and readable icons.
2. Left-drag on empty canvas space and confirm a selection rectangle appears.
3. Select multiple sound things and drag one selected node; confirm the selected group moves together.
4. Click and drag an unselected node; confirm it moves normally.
5. Middle-drag empty canvas space; confirm the viewport pans.
6. Confirm clicking, dragging, and adjusting waveform/transport/settings controls still works without moving nodes or creating a selection rectangle.
7. Confirm zoom controls and MiniMap navigation remain usable.

### Stage 3 — Expand sampler behavior into playable instruments and live MIDI input

- Extend sound things beyond the initial One-Shot/Loop sampler into note-triggered instruments.
- Add independent pitch control, note duration/hold behavior, and envelopes.
- Support polyphonic note playing where the selected instrument allows it.
- Connect a physical MIDI keyboard through the browser's Web MIDI API.
- Provide a clear MIDI input connection/device choice and show which sound thing receives the notes. The initial default can be the selected or explicitly armed sound thing.
- Handle note-on, note-off (including note-on with zero velocity), pitch, velocity, and MIDI channel. Prevent stuck notes when a device disconnects or input focus changes.
- Keep MIDI input separate from the audio engine: MIDI supplies performance events; the selected instrument turns those events into sound.
- Start without requiring MIDI System Exclusive support. Controller mappings such as sustain, pitch bend, modulation, and other CC messages can follow once basic note input is reliable.

The intended first MIDI milestone is live playing from a connected keyboard, not MIDI-file import or MIDI output to external hardware. The Web MIDI API requires a secure context and user permission, and browser support is not universal; detect support and communicate limitations rather than assuming every browser can connect. See the [MDN Web MIDI API reference](https://developer.mozilla.org/en-US/docs/Web/API/Web_MIDI_API). Tone.js already provides note-triggered [Sampler](https://tonejs.github.io/docs/Sampler) and polyphonic instrument primitives that can be evaluated before building custom voice handling.

### Stage 4 — Add timing and synchronization

- Introduce a workstation-wide master tempo.
- Preserve each sound thing's original tempo as reference information.
- Add tempo matching and synchronized loops.
- Account for loop length, start position, and rhythmic phase, not only BPM.
- Extend existing master synchronization toward timeline-free DJ-style beatmatching, independent effective BPM control, explicit tempo/phase alignment, and optional card-to-card sync as described in Section 9.

### Stage 5 — Add slicing and drum racks

- Divide samples into editable regions.
- Trigger slices individually.
- Map slices to playable pads/triggers.
- Preserve the original sound thing and shared source.

### Stage 6 — Add modular processing and routing

- Add per-sound-thing effect racks.
- Introduce explicit audio connections between sound things.
- Add sidechain and other signal-routing relationships.
- Keep audio routing separate from the canvas's visual edges.
- If implementing a native reverb device, follow the convolution reverb requirements in Section 7, including built-in and user-supplied impulse responses.

### Stage 7 — Add automation and modulation

- Automate sound-thing and effect parameters over time.
- Add LFOs and other modulation sources.
- Allow compatible controls to be linked visually and inspectably.

### Stage 8 — Production, portability, and recovery

- **Implemented in candidate 0.3.0:** portable workspace save/open through self-contained `.soundthing` project archives.
- Add recording and audio export. Preserve editable `.soundthing` project saving separately from rendered audio export in WAV, MP3 and FLAC. Support exporting an individual card, selected cards and the full mix; define and verify the render duration, routing/effects, and format-specific settings. Evaluate available browser-compatible encoders before choosing dependencies.
- Default saved project and audio filenames to a readable local-date suffix in DD MMM YYYY with lowercase month abbreviations (for example, `soundthing 10 nov 2026.soundthing` or `piano 10 nov 2026.wav`). Keep filenames editable where possible and avoid silent overwrites.
- Improve backup/recovery and source cleanup as project size and storage needs grow.
- Evaluate desktop packaging with Tauri when browser limitations or desktop-specific capabilities justify it.

### Later-stage refinement — Hardware-inspired instrument cards

Once the core musical functions and parameter model are stable, refine sound cards toward the compact, squarish, knob-oriented instrument/rack presentation described in Section 3. Preserve established playback, editing, routing and persistence behavior. Schedule the work based on functional maturity rather than a fixed release number.

## 15. Open Design Questions

- What are the primary gestures for creating, moving, opening, and playing sound things?
- How should playback modes be presented and changed?
- How should edits to imported source audio be handled when several sound things reference it?
- What is the preferred default for creating new objects versus modifying existing ones, given that iteration normally preserves the original?
- Which Ableton Live and Bitwig Studio slicing/drum-rack behaviors should be matched first?
- How should modular effect racks be laid out and connected beneath sound things?
- Which connection types should be supported between sound things, and how should audio, sidechain, sync, and control wires be distinguished?
- How should automation and LFOs be created, edited, and connected to sound thing/effect parameters?
- How can advanced routing and modulation remain discoverable without overwhelming the basic interface?
- How should original-tempo markers be displayed alongside master tempo and effective playback tempo?
- Which audio and canvas libraries meet the requirements in practice?
- What is the minimum viable recording and persistence workflow?
- Which desktop-specific capabilities justify packaging the web application?
- Which plugin formats, if any, are practical to support?

This is an initial design candidate, not a final technical specification. Stack choices remain provisional until requirements and prototypes have been evaluated.
