# USB-C, 16-pin SMD with through-hole legs: the port a PCB board carries

- **Author / Maintainer:** Mage (the model `usb_type-c.stl` and the GLB made from it); the receptacle it stands for: Same Sky (CUI Devices) UJ20-C-H-G-SMT-1-P16-TR
- **License:** MIT (Mage's own design)
- **Source:** Mage's model `usb_type-c.stl`; datasheet: the Same Sky UJ20-C-H-G-SMT-1-P16-TR sheet dated 09/12/2024, `samesky_cui_uj20-c-h-g-smt-1-p16-tr.pdf` (page 2 the mechanical drawing, page 3 the PCB layout)
- **Asset Origin:** Mage's own design

Files: `usb_type-c.stl` (Mage's model, drawn Y up: the PCB face at y 0, the mouth at its z -10.9 end),
`usb-c_16pin_pcb_peripheral.glb` (the app's GLB, converted with `Scripts/part_convert`: turned to Z up, a half turn about
it, then shifted so the mouth is at -y, the back at y 0 and the PCB face at z -1.6, the frame the part's figures are in),
two views, `samesky_cui_uj20-c-h-g-smt-1-p16-tr.pdf` (the datasheet of the receptacle this model stands for).

The model's box as converted: x -4.50 to 4.50, y -7.40 to 0.00, z -2.60 to 1.80 mm (the four shell tabs below the face, to
z -2.60; the port's mouth at the -y end).

What it is for: the USB-C port some PCB boards carry. It is a PCB peripheral, an attachment on the face of the PCB with no
mount of its own, and the case is cut out aligned to its face.

In the picker: the part `pcbAddon:usb_c_16pin_smd`, kind `pcbAddon` ("PCB add-on"), `attach: none` (listed and drawn;
mounted on a PCB by the step that follows). Its `dimensions.json` carries the PCB face (z -1.60), the component height (3.2
over the face), the 16 SMD tails and the four shell tabs, read off the earlier model; the model numbers no pin, so no pin
1 is declared.
