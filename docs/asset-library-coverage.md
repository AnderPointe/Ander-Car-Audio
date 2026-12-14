# Asset library coverage (generated)

Source workbooks: `Ander_3D_Asset_Production_1990-2026.xlsx` (sha256 `28730253b3ca…`), `Ander_Automotive_Customization_Catalog_1990-2026_v2_Mockup_Expanded.xlsx` (sha256 `3b4119511fcc…`).

## Manifest rows by category (QA Q15)

| Category | Total | Preview generated | SKU blocked (Q01/Q02) | Style option | Not started | Verified |
|---|---:|---:|---:|---:|---:|---:|
| Amplifier | 35 | 5 | 20 | 0 | 10 | 0 |
| Battery | 23 | 2 | 12 | 0 | 9 | 0 |
| Cable | 56 | 10 | 0 | 0 | 46 | 0 |
| Distribution | 13 | 3 | 0 | 0 | 10 | 0 |
| Enclosure | 40 | 2 | 0 | 0 | 38 | 0 |
| Installation | 45 | 2 | 0 | 0 | 43 | 0 |
| Integration | 14 | 0 | 0 | 0 | 14 | 0 |
| Lighting | 103 | 0 | 0 | 0 | 103 | 0 |
| Power support | 12 | 2 | 0 | 0 | 10 | 0 |
| Processor | 29 | 2 | 11 | 0 | 16 | 0 |
| Protection | 16 | 7 | 0 | 0 | 9 | 0 |
| Rack | 24 | 1 | 0 | 0 | 23 | 0 |
| Radio | 38 | 3 | 14 | 0 | 21 | 0 |
| Signal | 10 | 1 | 0 | 0 | 9 | 0 |
| Speaker | 58 | 4 | 6 | 0 | 48 | 0 |
| Subwoofer | 51 | 5 | 19 | 0 | 27 | 0 |
| Wheel | 84 | 0 | 0 | 84 | 0 | 0 |
| Wireless | 10 | 1 | 0 | 0 | 9 | 0 |
| **All** | **661** | **50** | **82** | **84** | **445** | **0** |

## Brand coverage by category and era

113 brands after alias resolution (8 aliases folded in). Research status for every brand: **not started** — the counts below are the workbook's era hints, not verified product availability.

| Category | Brands | 1990s | 2000s | 2010s | 2020s | Era hint missing | Researched |
|---|---:|---:|---:|---:|---:|---:|---:|
| Amplifiers | 64 | 40 | 54 | 62 | 60 | 0 | 0 |
| Batteries | 12 | 3 | 8 | 11 | 12 | 0 | 0 |
| DSP | 20 | 11 | 16 | 20 | 20 | 0 | 0 |
| Enclosures & racks | 3 | 0 | 2 | 3 | 3 | 0 | 0 |
| Head units | 21 | 17 | 18 | 21 | 20 | 0 | 0 |
| Install & accessories | 9 | 2 | 5 | 8 | 9 | 0 | 0 |
| Lighting | 3 | 1 | 2 | 3 | 3 | 0 | 0 |
| Power support | 3 | 0 | 3 | 3 | 3 | 0 | 0 |
| Signal & integration | 7 | 4 | 6 | 7 | 7 | 0 | 0 |
| Speakers | 52 | 35 | 46 | 51 | 50 | 0 | 0 |
| Subwoofers | 42 | 27 | 36 | 42 | 40 | 0 | 0 |
| Unclassified (brand name in category column) | 2 | 2 | 2 | 2 | 2 | 0 | 0 |
| Wiring | 10 | 4 | 6 | 10 | 10 | 0 | 0 |

Series references: 52 (none promoted to SKUs).

## Data-quality findings

- Source ID `EXT-PRO-01` (Additional generic) is used by AST-0647, AST-0653; kept both rows; natural key is (source_sheet, source_id, category).
- Source ID `EXT-PRO-02` (Additional generic) is used by AST-0648, AST-0654; kept both rows; natural key is (source_sheet, source_id, category).
- Source ID `EXT-PRO-03` (Additional generic) is used by AST-0649, AST-0655; kept both rows; natural key is (source_sheet, source_id, category).
- Brand_Research `categories` mixes case and synonyms (e.g. 'amps'/'Amplifiers') and in some rows holds a brand name (Axxess, PAC, EchoMaster, Stinger); the table above normalises them, the seed data keeps the original text.
- Manifest rows with any dimension: 0 of 661.
- Wire profiles: jacket OD and minimum bend radius are blank for all 17 gauges.
