# EC11 Rotary Encoder with Push Switch

The default encoder, primary model. An encoder key that names no `part` draws this part.

- **Author / Maintainer:** horfee, the model (`RotaryEncoder_Alps_EC11E-Switch_Vertical_H20mm`, submitted to KiCad's 3D library as merge request 549, https://gitlab.com/kicad/libraries/kicad-packages3D/-/merge_requests/549)
- **License:** CC-BY-SA 4.0 with the KiCad library exception (horfee's fork of kicad-packages3D, https://github.com/horfee/kicad-packages3D; `LICENSE-KiCad-3D.md` in this folder)
- **Source:** horfee/kicad-packages3D `Rotary_Encoder.3dshapes/RotaryEncoder_Alps_EC11E-Switch_Vertical_H20mm.step`
- **Asset Origin:** Sourced (open license)

## Description
EC11 incremental rotary encoder with push switch, 20 mm shaft, bare (no knob). Replaces the earlier Cosmos
bundle; the family id `ec11_rotary` is unchanged so boards that name it keep working.

## Included Asset Files
- `switch-ec11.glb` -- what the viewport draws: horfee's STEP converted with `Scripts/part_convert`, turned a quarter
  turn and fitted onto the earlier model's place (Anthony Berkow's GrabCAD model, no license), its square body
  centred on x = y = 0 (the body, not the shaft: the shaft's flat moves its own box off the axis) and its body
  from z -11.2 to -4.5, the three-pin row south (y -8) and the two-pin row north (y +7); z -14.38 (pin tips) to 15.43 (shaft top). A visual reference: it is
  a different model of the same encoder, within about half a millimetre of the earlier one.
- `LICENSE-KiCad-3D.md` -- the KiCad library license the model is offered under.
- `dimensions.json`, `ec11_rotary_datasheet.md` -- carried over from the replaced bundle; they describe the
  EC11 part, not a particular model. Where the model differs from them, the model is what the app draws.
