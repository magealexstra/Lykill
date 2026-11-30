# Push button, 12 x 12 mm

A 12 x 12 mm push button with a 12.8 x 12.8 cap and four legs, a PCB add-on: an attachment on the face of a PCB with no
mount of its own.

- **Model:** none drawn. The dropped model (`bouton_12x12mm`, a FreeCAD export with no author and no license) is kept in
  skemma with its GLB, FreeCAD source and cap pictures. The part's figures were read off it and still give its pads, box
  and cut.

Files: `bouton_12x12mm.step` (the model as dropped), `push_button_smt_12x12mm_pcb_peripheral.glb` (the app's GLB, the STEP
as it is: mm, the file's own axes and place, flat normals, no colour, no simplifying), `bouton_12x12mm.FCStd`, `green_cap.png`,
`red_cap.png`.

The model's box as converted: x -7.033 to 7.033, y -6.4 to 6.4, z -3.465 to 12.0 mm.

## Dimensions from the STEP (mm, 2026-10-17)

- Body 12 x 12, z 0 to 4.0; the cap 12.8 x 12.8, z 4.2 to 12.0 (round corners); a plunger 7 x 7 between them.
- Four legs, each a strip 1.0 wide, their tails (0.25 across) at x +-6.437, y +-2.5, reaching z -3.464.
- The PCB face is READ, not stated: the underside of the stop bump on each leg, z -1.6 (1.6 below the body, the tail
  1.864 long below it). Component height 13.6 over that face. Mage to confirm.
- The STEP names no pin, so no pin 1 is declared.

## In the picker

Part `pcbAddon:push_button_smt_12x12`, kind `pcbAddon` ("PCB add-on"), `attach: none`: listed and drawn, mounted on a PCB
by the step that follows. No port.
