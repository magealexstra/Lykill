# plateCheck -- a half's sculpted plate, alone

```
npm run plate:check -- --board dactyl-manuform-5x6 --left --parent mx
npm run plate:check -- --board dactyl-manuform-5x6                      # both halves, every parent
npm run plate:check -- --board dactyl-manuform-5x6 --left --parent mx --walls   # the SHELL: plate and walls
npm run plate:check -- --board rot --left --walls --ergonomic --hand large   # the half the app poses
npm run plate:check -- --board lily58-pro-handwired --left --flat   # the flat engine's half: the slab, then the full build
npm run plate:check -- --board rot --left --walls --ergonomic --hand small --tent 20
npm run plate:check -- --board rot --left --walls --ergonomic --without L_mi_0   # the half with a key deleted
```

Run from `ui/`. Options: `--board <id>` (repeatable; none: every sculpted stock board), `--left` / `--right`
(none: every body of the board), `--parent <mx|choc|choc_v1>` (repeatable; none: every parent in
`plateCheck.parents.ts`), `--without <id>[,<id>]` (the half with those switches deleted; its section below). `--walls`
builds through the walls instead (`stopAfter: 'walls'`: the plate and the walls with their rim,
no bosses, feet, finish, baseplate or underside), labels the line `shell-check`, takes the walls' expected genus,
adds the plate and walls stage times, and prints the walls' `rim:` line after the notch log: the walls' bar. About 2 s
a half; nothing is written.

It builds the half's sculpted plate as the app builds it below Walls (`buildSculptedCoarseShell` with
`stopAfter: 'plate'`, the stage pill's first stage): no walls, rim, bosses, feet, finish, baseplate or underside,
and no notch fallback (that search reads the finished case). The inputs are derived as the app derives them
(`derivePlateCheckHalfInputs` and `makePlateCheckSocket` in `plateCheck.halfInputs.ts`), so a plate here
is the plate the app builds for an unedited half.

Output, per half: one verdict line, `plate-check <board> <parent> <side>: PASS|FAIL`, with components (1), genus
(found / expected: one per socket), self-intersections, the thin-wall reading (`ok` or `FAIL`, then the thinnest
opposed-face reading, asserted at the nozzle's 2-line-width limit, and the thinnest ridge reading, which is reported
and never asserted; each with its position in the half's frame and the nearest socket), the volume, and the build's
and checks' time; then the plate's notch log lines (the perimeter walk, each notch / bay and its verdict, each fill).
Exit 1 on a failing verdict (components, genus, self-intersections, an opposed-face wall under the limit) or a build
that throws (named on the verdict line).

## --hardware: the case that prints

`--hardware` (with `--walls`) builds on through the Hardware stage: the walls with the mounts' joins (the pad blocks,
any loop an arm closes with a boss and the wall filled) and the parts' cuts, the bosses fused. The verdict's components
and genus are that shell's, against the engine's own count. The THIN WALL, on both the shell line and the full line, is
read on the case that prints: each mounted part's body unioned in by the export's own path (`withPartBodies`,
`mountToWall.setIn.ts`; `plateCheckWelledPrinted` and `plateCheckFlatPrints` in `plateCheck.mount.ts`). A `printed:` line under the parts' lines names
the bodies unioned, the printed case's components (asserted: 1) and how far its genus stands from the shell's (the
loops a body closes with its arms and the wall: read, never asserted). With `--flat` the half is always checked at
Hardware, and `--hardware` is accepted there. A welled half solves its own bosses from its own walls, as the app does
(a right half builds nothing of the left), and a `mounting:` line names each half's bosses (at the seed, moved,
skipped) and its feet (each one, its reason, the unclearable, the keys' coverage).

## --switch: a power switch in its wall

`--switch <rocker|round|none>` (with `--walls` or `--flat`) gives the half a power switch, a socket the wall is cut for.
A part named on the command line (`--mcu`, `--trrs`, `--switch`) is given no seat, so the rule lands it at its kind's
landing point (`mountToWall.wallSeat/`), snapped to its wall: the MCU at the back wall's inner end, the switch on the
back wall beside it, outboard, the TRRS on the inner side wall; a part left to the store keeps the board file's seat.
The parts' lines name the seat, the cut (the band, the wall's thickness, how far the front is off the wall's
outside) and a note where the wall is lower than the socket's band (amber in the collisions bar).

A type the flag's kind does not list is taken as the kind's that does: `--trrs trrs_jack_xkb_pj320a` on a PCB board
(`--flat`) is the PCB add-on jack, a PCB part at its seat (the outline's middle with no record), its `pcb part:` line
naming where its first port faces in the half's frame (two mirrored halves face `(-x, y)` and `(x, y)`).
A `@<footprint>` suffix stands a PCB part on that footprint of the board's njosn, as the picker does with the zone
selected: `--trrs trrs_jack_xkb_pj320a@J2` on `lily58-pro` is the jack on its corner footprint.

## --part: a part of any other kind

`--part <type>` (repeatable, with `--walls` or `--flat`) adds a part of whatever kind lists the option `type` (the
joystick `hw-504`, a rotary part `ec11_rotary`), as `--mcu` adds an MCU: the board's own parts of that kind replaced.

## --fit: a part's box clearance, as the Part fit card sets it

`--fit <partId>:<face>=<mm>` (repeatable, with `--walls` or `--flat`) sets the box clearance of the part `partId` on
`face` (`sides`, `face`, `back`, `below` or `over`) to `mm`, none below 0: the write the Part fit card's slider makes
(`fitWithClearance` over the part's declared clearance, so a value equal to the declared one leaves no `fit`). A part
named on the command line has the id `check_<kind>_<n>` (`check_trrs_1`, `check_mcu_1`); a part of the board's own has
its id in the list. A part id the list does not hold is an error naming the ids it holds. The part's `pcb part:` and
`pcb cut:` lines then read the instance's clearance, Below among them: `--trrs trrs_jack_xkb_pj320a@J2 --fit
check_trrs_1:below=2` cuts the jack's box and its run 2 mm under the body's underside.

## --faceplate: the parts named set in the faceplate

`--faceplate` (with `--mcu`, `--trrs`, `--switch` or `--part`, on a hand-wired board) sets each part those flags name in the
faceplate, its Body choice, in place of a wall (`mountToWall.faceplate.ts`): a socket of the plate at its landing on the
faceplate (the flat half's one plane; a welled half's, the top of the key nearest it), clear of every key by its own keep-out box (its Sides clearance, `fit` over the declared). A
`faceplate:` line names its seat on the half's anchor, its band frame's place in the half's frame, its band and the gap
to the nearest key (and the bar's line where it stands nearer).
On a flat half a `mounting:` line names each socket that takes a part's mounting rule (or meets the plate off its
height): its rule, its faces against the plate's, how far the plate covers it and the boss or pocket the plate holds it
with (`flatPlate.bandDepth.ts`, `socketSolid.mounting.ts`). A PCB part with no port names where its measured mouth
faces (`portFacts.axis`) on its `pcb part:` line.

## --seat: the MCU seated by hand (flat, hand-wired)

`--seat <x>,<y>,<z>,<yaw>[,<pitch>[,<roll>]]` (with `--flat` and `--mcu`) seats the MCU named at that pose in the half's
frame (`z` mm over the baseplate's top, degrees about the vertical, then the tilt) in place of its landing point. The
rule takes the pose as it is; a roll of 90 turns the mount's side pads up at the faceplate, so the mount is the PLATE's
(`mountToWall.rule.ts`). A PCB board's MCU stands on the PCB with no mount, so the flag needs a hand-wired board. With
`--flat` the half is also read as the two prints the export makes: a `printed walls:` and a `printed plate:` line, each
asserted one body, naming the mounts unioned into it (a plate's mount in the plate's, never the walls'). Both halves are
built raw first and a `halves:` line reads their raise needs: the difference, and whether this half was lifted to the
other's need (a half more than 1 mm under the other's is, as in the app; `useEnclosureGeometries.halfLift.ts`).

With `--walls --faceplate` (a welled half) `--seat` is the MCU's faceplate seat on the half checked, as the project holds
a seat: its band frame in the half's anchor's frame. The `faceplate:` line names its seat on the anchor and its band
frame's place in the half's frame.

## --auto-attach: a part auto attached from where it stands (flat)

`--auto-attach <id>` (with `--flat`; the MCU `--mcu` names is `check_mcu_1`) builds the half with the part where it
stands (its `--seat`, else its landing), publishes its parts and walls as the engine does, and runs the part card's
Auto Attach (`autoAttachPart`: the nearest wall, slid to where the most pads join, the seat written through the store's
setter), then reads and builds the half on the seat the store holds. Two `auto attach:` lines name the part before (its
seat, its cut, the arms its walls carry) and the toast with the stored seat; the part's own line after the build names
the arms the walls carry at the new seat.

## --nudge: a part moved by the nudge card

`--nudge <id>:<x>,<y>,<z>[:part|board|world]` (with `--ergonomic --walls`) builds the half, publishes its parts as the
engine does, selects the part `id` and moves it by the store's DOF shift (`translateSelection`, the nudge card's call;
frame `part`, the card's default, where none is named), then builds the half on the seat the store holds. A `nudge:`
line names the stored seat after the move, and again after the rebuild with where the part stands. The parts' seats
are read as the app reads them: the project's over the board file's. A part set in the faceplate is moved as `--turn`
turns one: the faceplate published, the part moved, and the half derived and built once on the seat the store holds,
with one `nudge:` line.

## --key-nudge, --key-turn: a key moved by the nudge card

`--key-nudge <id>:<x>,<y>,<z>[:board|world]` (mm) and `--key-turn <id>:<pitch>,<roll>,<yaw>[:board|world]` (degrees), with
`--ergonomic`, repeatable, applied in the order given: once the pose has settled, the key `id` (any key, matrix or thumb)
is selected and moved by the store's DOF call (`translateSelection`, `rotateSelection`), with both halves in the edit
scope (its twin moves too) and the pivot on Group (a lone key's move then reads no shown frame). Frame `board` where none
is named; a key's own frame (`part`) reads the viewport's shown frames, which the check has none of. A `key nudge:` or
`key turn:` line names what the store then holds for the key (its thumb deltas or its override). A Board step is not the
same vector as the viewport's Part step: a break found in the app is reached by the same act, not the same numbers.

## --turn: a part in the faceplate turned by the nudge card

`--turn <id>:<pitch>,<roll>,<yaw>[:part|board|world]` (with `--ergonomic --walls --faceplate` and the part named, e.g.
`--part hw-504`, id `check-joystick-1`) resolves the half's faceplate, selects the part and turns it by the store's DOF turn
(`rotateSelection`, degrees, frame `part` where none is named), then builds the half on the seat the store holds. A
`turn:` line names the stored seat; the `faceplate:` line names the seat's six degrees and its socket's axis off the
faceplate's normal.

## --hold: a move through the step holder

`--hold` (with `--nudge` or `--turn` on a part set in the faceplate) runs the move as the app does, through the step
holder (`heldMoveWrites`): the half's key nodes published as the canvas shows them (its own frame) and the keys its
parts ride as the engine publishes them, so the move stops where the app's stops (the contact stop, the plate's
keep-out). The `nudge:` or `turn:` line ends with what held it (the stop's own lines), or "the holder passed it".
Without it the part goes where the move asks, past any stop, which is how a break beyond a stop is reproduced.

With `--key-nudge` or `--key-turn`, `--hold` moves each key by the nudge card's call (`translateSelection`,
`rotateSelection`, the frames read from the published keys as the card reads them), on the half it is on (a key of
the other half is named and not moved), the half's parts in the faceplate published as resolved, through the same
step holder. The keys are not moved in the pose then; the `key nudge:` or `key turn:` line ends with what held it.

## --keep: the stage cache across a key move

`--keep` (with `--ergonomic --walls`, one half by `--left` or `--right`, and one `--key-nudge` or `--key-turn`; not with
`--hold`) builds the half with the app's stage cache and the screen's build, as the live build runs it: a first build, a
second on the height the first stored, a third on the same inputs, then the key moved by the nudge card's call and the half
built a fourth time. The half's verdict is not printed; the block is the output: the `key nudge:` or `key turn:` line,
then a row per build (`first build`, `stored height`, `same again`, `after the move`) with each stage `kept` or `built`,
a built stage with its ms and the build's own reason (`walls built:`, `bosses and baseplate built:`), a kept one with how
far what it reads moved where the screen kept it by that, and the build's total. A built stage the build gave no reason for
differs from the last run in its inputs (its key or the stage before it). With `--hardware` the mounting stage is a cell too. A key
of the other half is refused.

## --rest: the half's wrist rest

`--rest` (with `--flat`, or `--ergonomic --walls`) builds the half's wrist rest as the viewport does
(`CaseMeshRenderer/WristRestSolid.ts`), from the walls' bottom outer loop the half hands it and the store's defaults,
and prints a `rest:` verdict line and one table: bodies and genus, the back edge's gap to the case's contour (min and
max along the case's width), the rest's plan area inside the case's outline, the edge treatment read on the back edge
(its points against the chamfer's or fillet's profile, and the edge's top under the top's height) and the bump-on
pockets with their edges' clearance (`plateCheck.rest.ts`), the volume, and a `vault:` line. The rest stands at the
board file's `case.wristRestPose` (none when absent), mirrored on the right half, named on a `pose:` line; every
reading is made in the rest's own frame, and with a pose the gap's minimum is held at the gap or more (the rest may
stand off the case) where with none it is held at the gap. A rest that fails names its reason and its raw surface. `--vault` (with
`--rest`) turns the rest's underside vault on, through the write its switch makes; the `vault:` line then reads the
skin at its thinnest along the cup's bottom and over the whole rest (the top over the vault's ceiling on vertical lines)
and the steepest overhang of a downward face over the floor, or the reason the vault was left out.

`--rest-two` (with `--rest` and `--flat` or `--walls`) builds a one-body board's pair of rests: the left one left of the case's middle on
the stored pose, the right on its right on the pose mirrored, each read as above (`... left rest:`, `... right
rest:`) and a `pair:` line that fails when the two overlap in plan.

`--pockets` (with `--rest`) turns the rest's weight pockets on, through the write their switch makes; a `weights:` line
then reads the diameter (share, maximum and millimetres), the cylinders' bottom over the base, each corner's cylinder
and its height (or that the corner is too low), the closed voids found in the solid and their volumes, and the pause
height over the base. A `bodies` count is the solid's outward shells; the voids are its inward ones. The `rest:` line
carries the rest's build time.

## --without: the half with keys deleted

`--without <id>[,<id>]` (repeatable; needs `--ergonomic` or `--flat`) builds the half with the named switches deleted.
The delete is the app's own: once the board has loaded, the store's `removeScopeMembers` marks the ids
(`removedNativeSwitchIdsByBoard`), and the half is then built as the viewport builds it. The board file is not touched.
An id the board does not have is refused by name. Only the named ids are deleted: the app's Both edit scope also
deletes each key's mirror twin, so name both to check that. The label gains `without <ids>`; with no `--without` it
carries no such tail.

A deleted finger key is posed and not built: the well places the hand from every finger switch the board file gives
it, so the keys left stand where they do on the whole board, the plate's rows are the file's (the map line shows the
deleted key's row empty) and the plate closes over the empty place with a web. A deleted thumb key is left out before
the pose, but for the primary: it is posed and not built too, so the cluster stays anchored on its place and the thumb
keys left stand where they do on the whole board.

## --screws: the Attachment card's Fasteners (welled)

`--screws <n>` with `--ergonomic --walls --hardware` asks the half `n` fasteners at least (`fastenerMinCount`, 0 asks
nothing) and prints the screws the rule placed as one table under the `mounting:` line: each screw's arc along the lip,
its place, the gap to the next and why it stands there (`asked-count` marks the ones the count added). The last line
replays the added screws on the rule's own set: each must be the midpoint of the largest gap the screws before it left.

## --baseplate: the Baseplate Thickness slider (welled)

`--baseplate <mm>` with `--ergonomic` sets the baseplate's thickness (`baseplateThicknessMm`, within the slider's
range) after the board opens, over its file's `case` block. A welled half whose joint would need a column on a slab
that thin is refused at the walls, the reason on the verdict line.

## --ergonomic: the half the app's viewport poses

`--ergonomic` (needs `--board <id>`; any board, flat or sculpted) builds the half the app's viewport builds under the
ergonomics, the board's own switch (`--parent` is refused). The pose is the app's own store, driven through its own
actions in the order the controls take them (`plateCheck.ergonomic.ts`): the board loaded (`loadBoardFile`,
`setActiveBoardId` and its board facts: the file's switch, adjustments, welled thumb shape), Ergonomic
mode, the hand, then the tent and the thumb disparity. The half's nodes are the canvas's
(`buildShownHalfNodes` on `resolveRenderBoard`'s board), which `CaseMeshRenderer` hands the shell as they are (each
finger key's matrix cell is on its node), its inputs `useSculptedShell`'s (`derivePlateCheckHalfInputs` over the
store's state). With no pose option the half is the app's untouched board in Ergonomic mode, what loads.

- `--hand small|medium|large`: the hand size (`setHandSizePreset`); default the board file's `poseDefaults.handSize`.
- `--tent <deg>`: the Ergonomics Tenting (`ergonomicsTentingDeg`); default the board file's `poseDefaults.tentDeg`.
- A line per extended key Edge Meet placed follows the half's lines: its
  `extendedTurn` stage (`trace <key> extendedTurn <pose>`, the reading `parent <key>` (`-`: the parent's curve
  continued), its rise over the parent's cap face, its roll and the parent's, the two meeting edges' height difference
  and plan gap before the walk, the row walk's slide along the edge, the column walk's slide and the plan gap after it).
- `--trace`: the pose's stage record (`KeyNode.poseTrace`) in place of those lines: a column line,
  then one line per key per stage that moved it, `trace <key> <stage> x y z pitch roll yaw <reading>` (mm to 0.001,
  degrees to 0.01, the half's frame, the board height on), the stages in the pose's order (`POSE_STAGES`: anchor, shape,
  tipOffset, splay, rowChord, columnWalk, extendedTurn, drop, clearance, planKeepOut, tent) and the stage's reading where it has
  one (the walk's slide, the clearance's push and the hand's shift, the drop, the tip offset's turn and lift, the meeting
  edge). The
  `[ POSE ]` entry's expander prints the same lines (`poseReadout.trace.ts`). It changes no built byte.

The label names the pose as the store holds it (`ergonomic hand large tent 12 tilt 0 switch MX
socket mx`). After the half's verdict and log lines come the collisions bar's key pairs for the posed nodes, as
`useViewportValidation` reads them: `collisions: PASS|FAIL` with the bar's summary and its counts, then `pair <a> / <b>:
<mm> ok|deficit|collision` for every pair the detector evaluates (tightest first; `deficit` under the 0.50 mm buffer,
`collision` when the keep-out boxes meet), then `part <key> / <part>: <mm> collision` for each key whose keep-out box strikes a part on a wall (`PART_KEY_CLEARANCE_MM`; with
`--walls`, and with `--flat` beside the part lines), with the `part bodies:` line before them, then `web <a> / <b> (<bridge>)`
for each socket throat under the minimum. `export parts check: ok|BLOCKED` is the Production tab's stop on a first export
(`missingExportParts`) as the store holds the board. The
half's build writes its lines into the bar's store channels as the app's engine writes them (`plateCheck.barLines.ts`:
the case frame that threw, the walls' report, the parts set in the faceplate, and at Hardware the mounting, the parts on
the walls and the export solid's tripwire), and the line counts them by the bar's own merge (`withCaseFailures`): the
summary is the bar's, its tail `the bar: errors <n>, cautions <n>, withheld <n>` the bar's counts, and each line follows
the pairs as `<kind>: <message>`. Any such line FAILS the verdict, a caution too. A
failing collisions verdict fails the run too. A board that is not on the sculpted engine in the pose (unassigned, or a
standard PCB shown) is named on a FAIL line: the flat engine builds its case, not this check.

Files: `plateCheck.run.mjs` (the launcher: Vite's SSR module loader with `vite.scripts.config.ts`),
`plateCheck.main.ts` (arguments, the checks, the report), `plateCheck.ergonomic.ts` (`--ergonomic`: the store posed, the
collisions; `--without`: the delete), `plateCheck.mount.ts` (the parts on the walls, the case that prints), `plateCheck.flat.ts` (`--flat`),
`plateCheck.halfInputs.ts` (a half's inputs as the app derives them), `plateCheck.screws.ts` (the `--screws` table). Type-check with `npx tsc --noEmit -p scripts/plateCheck`.
