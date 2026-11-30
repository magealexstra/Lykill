# Component: EC11 Encoder Socket, PCB

- **Author / Maintainer:** Mage
- **License:** MIT (Mage's own design)
- **Source:** Designed by Mage, 2026-09-30 (file name in the CAD tool: `pcb-ec11-Socket-V1`)
- **Asset Origin:** Own design (printed part), STL from Mage's CAD, converted to GLB by `Scripts/part_convert/part_convert_run.py`

## Description
The printed socket an encoder key builds in the plate of a PCB board, in place of the ordinary switch socket.
It stands 1.0 mm off the PCB face, over the encoder soldered to the board: the encoder body sits in a cavity
open at the underside, the bushing comes up through a hole in a 3.0 mm cap, and the top face is chamfered
below. A notch in the cap's underside, on the -Y (south) side of the bushing hole, takes the encoder's
anti-rotation lug; the EC11 model is turned to this notch.

## Included Asset Files
- `socket-ec11-pcb.stl` -- Mage's source, binary STL, millimetres, Y-up, PCB face at y 0, body y 1.0 to 9.6. The
  part sits 0.1245 mm off its origin front to back (the bushing hole's axis is at STL z +0.1245).
- `socket-ec11-pcb.glb` -- what the plate code loads: millimetres, Z up, scene root at identity, one closed
  welded mesh (positions welded at 1e-4 mm, genus 1). Converted with
  `.venv/bin/python -m Scripts.part_convert.part_convert_run socket-ec11-pcb.stl socket-ec11-pcb.glb --top-at 0 --shift-y-mm 0.1245 --shift-z-mm -5.0`.
  Frame change: STL (x, y, z) becomes (x, -z, y), recentred on the bushing hole's axis; z 0 is the bottom of the
  top chamfer.

## Seat rule (Mage, 2026-09-30)
The bottom of the chamfer at the socket's top aligns to the top of the faceplate: local z = 0 is the plate's top
face. In PCB mode that is 5.0 mm above the PCB face, so the 1 mm standoff and this rule agree: the PCB face is
z -5.0, the socket's underside z -4.0, its top z +4.6 (4.6 mm above the plate). The vertical side face below the
chamfer (z -4.0 to 0) is the face the plate stitches to. The axis of the bushing hole is x = y = 0.

## Measured dimensions (from the STL, 2026-09-30; GLB frame, z 0 = bottom of the top chamfer)
- Body 20.16 (X) x 20.0 (Y) in plan, z -4.0 to +4.6; vertical sides up to z 0, then a chamfer (about 0.65 mm
  inward per mm of rise) to a top face about 13.4 (X) x 13.2 (Y).
- Cavity under the cap, open at the underside, ceiling at z +1.6: 14.16 across in X for most of its height
  (15.97 at the underside, a lead-in), 16.5 across in Y at its widest (z -2.5 to -1.5), narrowing with the
  outer chamfer to 12.8 at the ceiling.
- Cap, z +1.6 to +4.6 (3.0 mm): bushing hole 8.0 (Y) x 8.16 (X) across (radius 4.00 to 4.08), with lead-ins on
  both faces.
- Lug notch: 2.02 wide (X), 5.554 to 6.4535 from the axis on the -Y side, z +1.6 to about +3.6, open to the cavity.
- Volume 1556.7 mm3 (from the GLB).

Where these differ from earlier figures (bushing hole "about 7 mm across"), the STL is
authoritative and the numbers above are the measured ones.
