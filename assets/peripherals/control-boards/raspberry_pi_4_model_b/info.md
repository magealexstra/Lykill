# Raspberry Pi 4 Model B and mount

- **Author / Maintainer:** Mage
- **License:** MIT (Mage's own design)
- **Source:** Mage's own design, drawn for lykill (his model of the board and its mount, 2026-10-18)
- **Asset Origin:** Own design (Mage's STLs)

## Included Asset Files
- `Raspberry Pi 4 Model B_V2.stl`
- `raspberry_pi_4_model_b_mount_NV3.stl`
- `raspberry_pi_4_model_b.glb`: the board, made from the STL with `Scripts.part_convert.part_convert_run --keep-axes --yaw-deg 180 --shift-z-mm 0.8` (top up, underside at z 0, side-port edge at +y)
- `raspberry_pi_4_model_b_mount_NV3.glb`: the mount, made from the STL with `--keep-axes --yaw-deg 90` (the side face's wall at the low-z end)
- `raspberry_pi_4_model_b.thumb.png`, `raspberry_pi_4_model_b_mount_NV3.thumb.png`: the picker's images (`npm run parts:thumbs`)
- `dimensions.json`: the record the catalog reads
