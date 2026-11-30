# XKB PJ-320A 3.5mm TRRS Audio Jack

**The catalog's TRRS jack.** Mage 2026-09-30: this is the jack on about 90% of the PCB boards (the split-keyboard
interconnect). The Same Sky SJ-43514 (`jack_35mm_trrs`) stays in the catalog beside it.

- **Author / Maintainer:** Mage, the model (`pj320a_jack_nv1.stl`, a look-alike of the jack's body, no pins); the jack: XKB Industrial Precision Co., Limited (XKB Connection)
- **License:** MIT (Mage's own design)
- **Source:** Mage's `pj320a_jack_nv1.stl`, stood up (y up to z up) and set on the earlier model's body box (x -7.31 to 6.69, y -2.69 to 3.31, z 12 to 17, the mouth at -x); the earlier model, XKB's own STEP with no license, is replaced. The part's figures (pins, pads, box, port) are unchanged: the cut and the fit read them, not the model
- **Asset Origin:** Mage's own design
- **Manufacturer Part Number (MPN):** PJ-320A
- **Documentation:** `pj320a_xkb_drawing.pdf` (XKB drawing, revision A1, 2025-03-03)
- **Pinout / Conductors:** 4 conductors (Tip, Ring 1, Ring 2, Sleeve) TRRS.
- **Mounting:** through-hole right angle PCB mount; two 1.40 mm locating holes 7.00 mm apart; four contact pads.
- **Rating:** 30 V 0.5 A; 5000 mating cycles minimum; insertion and extraction force 3 to 20 N.

## Dimensions from the drawing (mm)

All read from `pj320a_xkb_drawing.pdf` and carried into `dimensions.json`. "Front face" is the body face the
barrel collar sticks out of.

- Body: 12.20 long x 6.20 wide x 5.00 tall.
- Barrel collar: 2.00 proud of the front face (14.20 overall), plug opening 3.60 diameter. The collar's outside
  diameter is not dimensioned on the drawing.
- Plug axis: 2.50 below the body top (2.50 above the PCB face).
- Pins: 1.00 wide, reaching 2.80 below the body (7.80 overall height); four pads at 3.20, 6.20 and 10.20 from
  the front face on one side and 11.40 from it on the other, the two columns 4.60 apart.
- PCB locating holes: 2 x 1.40 diameter at 1.60 and 8.60 from the front face (7.00 apart); the pegs under the
  body are 1.00 tall.

## Dimensions from the STEP (mm, 2026-10-17)

`jack_35mm_trrs_xkb_pj320a_pcb_peripheral.glb` is `pj320a.step` as it is (the file's own axes and place, flat normals,
no colour, no simplifying): x along the plug axis with the mouth at -x, y across, z up from the PCB. Its box: x -7.307
to 6.693, y -2.685 to 3.315, z 9.0 to 17.0.

- The PCB face is the body's underside, z 12.0; the body is 5.0 tall (z 12.0 to 17.0), 12.0 long behind the collar
  (x -5.307 to 6.693) and 6.0 wide (the drawing says 12.2 and 6.2).
- The collar stands 2.0 proud of the body's front (x -7.307 to -5.307), 5.0 across, the plug bore 3.6 across at the
  mouth; the plug axis at y 0.291, z 14.5 (2.5 over the PCB face).
- Two pegs 0.8 across at (-3.81, 0.29) and (3.19, 0.31), z 11.0 to 12.0.
- Four pins reach z 9.0 (3.0 below the face), their tips at (-1.91, 2.63), (1.07, 2.64), (5.05, 2.64), (6.10, -2.01).
  The STEP names no pin, so no pin 1 is declared.

## In the picker

Part `pcbAddon:trrs_jack_xkb_pj320a`, kind `pcbAddon` ("PCB add-on"), `attach: none`: listed and drawn, mounted on a PCB
by the step that follows. The plug's overmold size (the port profile) is in neither the STEP nor the drawing: asked.
