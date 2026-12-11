import type { AudioBrand } from './brandTypes';
// Owner-curated directory; categories, tiers and country are proposed, not audited.
// Do not promote identity or product verification from this list.
const PROPOSED: readonly Omit<AudioBrand,'officialWebsite'|'identityStatus'|'verifiedAt'|'sources'>[] = [
  {
    "id": "sundown-audio",
    "name": "Sundown Audio",
    "aliases": [
      "Sundown"
    ],
    "tier": "benchmark",
    "categories": [
      "subwoofer",
      "amp_mono",
      "amp_multi",
      "speaker"
    ],
    "country": "USA"
  },
  {
    "id": "jl-audio",
    "name": "JL Audio",
    "aliases": [
      "JL"
    ],
    "tier": "benchmark",
    "categories": [
      "subwoofer",
      "amp_mono",
      "amp_multi",
      "speaker",
      "dsp"
    ],
    "country": "USA"
  },
  {
    "id": "dc-audio",
    "name": "DC Audio",
    "aliases": [
      "DC"
    ],
    "tier": "benchmark",
    "categories": [
      "subwoofer",
      "amp_mono",
      "amp_multi"
    ],
    "country": "USA"
  },
  {
    "id": "fi-car-audio",
    "name": "Fi Car Audio",
    "aliases": [
      "Fi"
    ],
    "tier": "benchmark",
    "categories": [
      "subwoofer"
    ],
    "country": "USA"
  },
  {
    "id": "dd-audio",
    "name": "DD Audio",
    "aliases": [
      "Digital Designs"
    ],
    "tier": "benchmark",
    "categories": [
      "subwoofer",
      "amp_mono",
      "amp_multi",
      "speaker",
      "dsp"
    ],
    "country": "USA"
  },
  {
    "id": "stereo-integrity",
    "name": "Stereo Integrity",
    "aliases": [
      "SI"
    ],
    "tier": "enthusiast",
    "categories": [
      "subwoofer",
      "speaker"
    ],
    "country": "USA"
  },
  {
    "id": "adire-audio",
    "name": "Adire Audio",
    "aliases": [
      "Adire"
    ],
    "tier": "enthusiast",
    "categories": [
      "subwoofer",
      "speaker"
    ],
    "country": "USA"
  },
  {
    "id": "american-bass",
    "name": "American Bass",
    "aliases": [
      "AB"
    ],
    "tier": "enthusiast",
    "categories": [
      "subwoofer",
      "amp_mono",
      "amp_multi",
      "speaker"
    ],
    "country": "USA"
  },
  {
    "id": "b2-audio",
    "name": "B2 Audio",
    "aliases": [
      "B2"
    ],
    "tier": "enthusiast",
    "categories": [
      "subwoofer",
      "amp_mono",
      "amp_multi",
      "speaker"
    ],
    "country": "Denmark"
  },
  {
    "id": "resilient-sounds",
    "name": "Resilient Sounds",
    "aliases": [
      "RS"
    ],
    "tier": "enthusiast",
    "categories": [
      "subwoofer",
      "amp_mono",
      "amp_multi"
    ],
    "country": "USA"
  },
  {
    "id": "dayton-audio",
    "name": "Dayton Audio",
    "aliases": [
      "Dayton"
    ],
    "tier": "enthusiast",
    "categories": [
      "subwoofer",
      "speaker",
      "dsp"
    ],
    "country": "USA"
  },
  {
    "id": "incriminator-audio",
    "name": "Incriminator Audio",
    "aliases": [
      "IA"
    ],
    "tier": "enthusiast",
    "categories": [
      "subwoofer",
      "amp_mono",
      "amp_multi",
      "speaker"
    ],
    "country": "USA"
  },
  {
    "id": "alpine",
    "name": "Alpine",
    "aliases": [
      "Alpine Electronics"
    ],
    "tier": "mainstream",
    "categories": [
      "subwoofer",
      "amp_mono",
      "amp_multi",
      "speaker",
      "dsp",
      "head_unit"
    ],
    "country": "Japan"
  },
  {
    "id": "kicker",
    "name": "Kicker",
    "aliases": [
      "Stillwater Designs"
    ],
    "tier": "mainstream",
    "categories": [
      "subwoofer",
      "amp_mono",
      "amp_multi",
      "speaker",
      "dsp",
      "wiring"
    ],
    "country": "USA"
  },
  {
    "id": "rockford-fosgate",
    "name": "Rockford Fosgate",
    "aliases": [
      "Rockford",
      "RF"
    ],
    "tier": "benchmark",
    "categories": [
      "amp_mono",
      "amp_multi",
      "subwoofer",
      "speaker",
      "dsp"
    ],
    "country": "USA"
  },
  {
    "id": "down4sound",
    "name": "Down4Sound",
    "aliases": [
      "D4S"
    ],
    "tier": "benchmark",
    "categories": [
      "amp_mono",
      "amp_multi",
      "subwoofer",
      "battery",
      "wiring"
    ],
    "country": "USA"
  },
  {
    "id": "stetsom",
    "name": "Stetsom",
    "aliases": [],
    "tier": "enthusiast",
    "categories": [
      "amp_mono",
      "amp_multi",
      "dsp"
    ],
    "country": "Brazil"
  },
  {
    "id": "taramps",
    "name": "Taramps",
    "aliases": [],
    "tier": "enthusiast",
    "categories": [
      "amp_mono",
      "amp_multi",
      "dsp"
    ],
    "country": "Brazil"
  },
  {
    "id": "soundigital",
    "name": "SounDigital",
    "aliases": [],
    "tier": "enthusiast",
    "categories": [
      "amp_mono",
      "amp_multi"
    ],
    "country": "Brazil"
  },
  {
    "id": "deaf-bonce",
    "name": "Deaf Bonce",
    "aliases": [
      "Alphard",
      "Apocalypse",
      "Machete"
    ],
    "tier": "enthusiast",
    "categories": [
      "amp_mono",
      "amp_multi",
      "subwoofer",
      "speaker"
    ],
    "country": "Global"
  },
  {
    "id": "marts-digital",
    "name": "Marts Digital",
    "aliases": [
      "Marts"
    ],
    "tier": "enthusiast",
    "categories": [
      "amp_mono",
      "amp_multi",
      "dsp"
    ],
    "country": "Brazil"
  },
  {
    "id": "audiocontrol",
    "name": "AudioControl",
    "aliases": [],
    "tier": "benchmark",
    "categories": [
      "dsp",
      "amp_mono",
      "amp_multi"
    ],
    "country": "USA"
  },
  {
    "id": "helix",
    "name": "Helix (Audiotec Fischer)",
    "aliases": [
      "Helix",
      "Audiotec Fischer"
    ],
    "tier": "benchmark",
    "categories": [
      "dsp",
      "amp_mono",
      "amp_multi",
      "speaker"
    ],
    "country": "Germany"
  },
  {
    "id": "kenwood",
    "name": "Kenwood",
    "aliases": [
      "Kenwood Excelon"
    ],
    "tier": "mainstream",
    "categories": [
      "head_unit",
      "amp_mono",
      "amp_multi",
      "speaker",
      "subwoofer"
    ],
    "country": "Japan"
  },
  {
    "id": "pioneer",
    "name": "Pioneer",
    "aliases": [
      "Pioneer Car Audio"
    ],
    "tier": "mainstream",
    "categories": [
      "head_unit",
      "amp_mono",
      "amp_multi",
      "speaker",
      "subwoofer"
    ],
    "country": "Japan"
  },
  {
    "id": "prv-audio",
    "name": "PRV Audio",
    "aliases": [
      "PRV"
    ],
    "tier": "benchmark",
    "categories": [
      "speaker",
      "amp_mono",
      "amp_multi"
    ],
    "country": "Brazil / USA"
  },
  {
    "id": "bc-speakers",
    "name": "B&C Speakers",
    "aliases": [
      "B&C"
    ],
    "tier": "enthusiast",
    "categories": [
      "speaker"
    ],
    "country": "Italy"
  },
  {
    "id": "audiofrog",
    "name": "Audiofrog",
    "aliases": [],
    "tier": "enthusiast",
    "categories": [
      "speaker",
      "subwoofer"
    ],
    "country": "USA"
  },
  {
    "id": "focal",
    "name": "Focal",
    "aliases": [
      "Focal-JMlab"
    ],
    "tier": "benchmark",
    "categories": [
      "speaker",
      "subwoofer",
      "amp_multi"
    ],
    "country": "France"
  },
  {
    "id": "mechman",
    "name": "Mechman Alternators",
    "aliases": [
      "Mechman"
    ],
    "tier": "benchmark",
    "categories": [
      "alternator",
      "wiring"
    ],
    "country": "USA"
  },
  {
    "id": "js-alternators",
    "name": "JS Alternators",
    "aliases": [
      "JS"
    ],
    "tier": "enthusiast",
    "categories": [
      "alternator",
      "wiring"
    ],
    "country": "USA"
  },
  {
    "id": "xs-power",
    "name": "XS Power",
    "aliases": [
      "XS Power Batteries"
    ],
    "tier": "benchmark",
    "categories": [
      "battery",
      "battery_accessory",
      "wiring",
      "distribution"
    ],
    "country": "USA"
  },
  {
    "id": "knukonceptz",
    "name": "Knukonceptz",
    "aliases": [
      "Knu"
    ],
    "tier": "benchmark",
    "categories": [
      "wiring",
      "distribution",
      "battery_accessory"
    ],
    "country": "USA"
  },
  {
    "id": "sky-high-car-audio",
    "name": "Sky High Car Audio",
    "aliases": [
      "SHCA",
      "Sky High"
    ],
    "tier": "benchmark",
    "categories": [
      "wiring",
      "distribution",
      "battery_accessory"
    ],
    "country": "USA"
  },
  {
    "id": "smd",
    "name": "Steve Meade Designs (SMD)",
    "aliases": [
      "SMD",
      "SMD (Steve Meade Designs)"
    ],
    "tier": "benchmark",
    "categories": [
      "distribution",
      "battery_accessory",
      "wiring"
    ],
    "country": "USA"
  },
  {
    "id": "pac-audio",
    "name": "PAC Audio",
    "aliases": [
      "PAC"
    ],
    "tier": "mainstream",
    "categories": [
      "battery_accessory",
      "dsp"
    ],
    "country": "USA"
  },
  {
    "id": "yinlong",
    "name": "Yinlong (Gree Altairnano)",
    "aliases": [
      "Yinlong LTO",
      "Yinlong New Energy"
    ],
    "tier": "enthusiast",
    "categories": [
      "battery"
    ],
    "country": "China"
  },
  {
    "id": "banda",
    "name": "Banda Audioparts",
    "aliases": [
      "Banda"
    ],
    "tier": "enthusiast",
    "categories": [
      "amp_mono",
      "amp_multi",
      "dsp"
    ],
    "country": "Brazil"
  },
  {
    "id": "brax",
    "name": "BRAX",
    "aliases": [
      "BRAX Audiotec Fischer"
    ],
    "tier": "benchmark",
    "categories": [
      "amp_multi",
      "amp_mono",
      "dsp",
      "speaker",
      "subwoofer"
    ],
    "country": "Germany"
  },
  {
    "id": "us-acoustics",
    "name": "US Acoustics",
    "aliases": [],
    "tier": "enthusiast",
    "categories": [
      "amp_mono",
      "amp_multi"
    ],
    "country": "USA"
  },
  {
    "id": "nvx",
    "name": "NVX",
    "aliases": [
      "NVX Audio"
    ],
    "tier": "enthusiast",
    "categories": [
      "amp_mono",
      "amp_multi",
      "subwoofer",
      "speaker",
      "wiring",
      "distribution"
    ],
    "country": "USA"
  },
  {
    "id": "xion-car-audio",
    "name": "Xion Car Audio",
    "aliases": [
      "Xion"
    ],
    "tier": "enthusiast",
    "categories": [
      "amp_mono",
      "amp_multi",
      "subwoofer"
    ],
    "country": null
  },
  {
    "id": "morel",
    "name": "Morel",
    "aliases": [
      "Morel HiFi"
    ],
    "tier": "benchmark",
    "categories": [
      "speaker",
      "subwoofer",
      "amp_multi"
    ],
    "country": "Israel"
  },
  {
    "id": "hertz",
    "name": "Hertz",
    "aliases": [
      "Hertz Car Audio",
      "Elettromedia"
    ],
    "tier": "benchmark",
    "categories": [
      "speaker",
      "subwoofer",
      "amp_mono",
      "amp_multi"
    ],
    "country": "Italy"
  },
  {
    "id": "ds18",
    "name": "DS18",
    "aliases": [],
    "tier": "mainstream",
    "categories": [
      "speaker",
      "subwoofer",
      "amp_mono",
      "amp_multi",
      "dsp",
      "wiring"
    ],
    "country": "USA"
  },
  {
    "id": "eighteen-sound",
    "name": "Eighteen Sound",
    "aliases": [
      "18 Sound"
    ],
    "tier": "enthusiast",
    "categories": [
      "speaker",
      "subwoofer"
    ],
    "country": "Italy"
  },
  {
    "id": "faitalpro",
    "name": "FaitalPRO",
    "aliases": [
      "Faital"
    ],
    "tier": "enthusiast",
    "categories": [
      "speaker",
      "subwoofer"
    ],
    "country": "Italy"
  },
  {
    "id": "crescendo-audio",
    "name": "Crescendo Audio",
    "aliases": [
      "Crescendo"
    ],
    "tier": "enthusiast",
    "categories": [
      "speaker",
      "amp_mono",
      "amp_multi",
      "subwoofer"
    ],
    "country": "USA"
  },
  {
    "id": "stevens-audio",
    "name": "Stevens Audio",
    "aliases": [],
    "tier": "enthusiast",
    "categories": [
      "speaker"
    ],
    "country": "USA"
  },
  {
    "id": "cdt-audio",
    "name": "CDT Audio",
    "aliases": [
      "CDT"
    ],
    "tier": "enthusiast",
    "categories": [
      "speaker",
      "subwoofer",
      "amp_multi"
    ],
    "country": "USA"
  },
  {
    "id": "limitless-lithium",
    "name": "Limitless Lithium",
    "aliases": [
      "Limitless"
    ],
    "tier": "benchmark",
    "categories": [
      "battery",
      "battery_accessory"
    ],
    "country": "USA"
  },
  {
    "id": "singer-alternators",
    "name": "Singer Alternators",
    "aliases": [
      "Singer"
    ],
    "tier": "benchmark",
    "categories": [
      "alternator"
    ],
    "country": "USA"
  },
  {
    "id": "brand-x-electrical",
    "name": "Brand X Electrical",
    "aliases": [
      "Brand X"
    ],
    "tier": "enthusiast",
    "categories": [
      "alternator",
      "wiring"
    ],
    "country": "USA"
  },
  {
    "id": "autotech-engineering",
    "name": "Autotech Engineering",
    "aliases": [
      "Autotech Alternators"
    ],
    "tier": "enthusiast",
    "categories": [
      "alternator"
    ],
    "country": "USA"
  },
  {
    "id": "odyssey",
    "name": "Odyssey Battery",
    "aliases": [
      "Odyssey",
      "EnerSys Odyssey"
    ],
    "tier": "benchmark",
    "categories": [
      "battery",
      "battery_accessory"
    ],
    "country": "USA"
  },
  {
    "id": "glow-voltage",
    "name": "GLOW Voltage",
    "aliases": [
      "Glow Voltage"
    ],
    "tier": "enthusiast",
    "categories": [
      "battery_accessory",
      "battery"
    ],
    "country": null
  },
  {
    "id": "heltec",
    "name": "Heltec",
    "aliases": [
      "Heltec BMS",
      "Heltec Automation"
    ],
    "tier": "enthusiast",
    "categories": [
      "battery_accessory"
    ],
    "country": "China"
  },
  {
    "id": "eb-flex",
    "name": "EB Flex",
    "aliases": [
      "Direct Wire EB Flex"
    ],
    "tier": "enthusiast",
    "categories": [
      "wiring"
    ],
    "country": "USA"
  },
  {
    "id": "stinger",
    "name": "Stinger",
    "aliases": [
      "Stinger Electronics",
      "AAMP Global"
    ],
    "tier": "mainstream",
    "categories": [
      "wiring",
      "distribution",
      "battery_accessory",
      "head_unit"
    ],
    "country": "USA"
  },
  {
    "id": "audison",
    "name": "Audison",
    "aliases": [
      "Elettromedia Audison"
    ],
    "tier": "benchmark",
    "categories": [
      "dsp",
      "amp_mono",
      "amp_multi",
      "speaker",
      "subwoofer"
    ],
    "country": "Italy"
  },
  {
    "id": "sony",
    "name": "Sony",
    "aliases": [
      "Sony Mobile ES",
      "Sony Car Audio"
    ],
    "tier": "mainstream",
    "categories": [
      "head_unit",
      "amp_mono",
      "amp_multi",
      "speaker",
      "subwoofer"
    ],
    "country": "Japan"
  }
];
export const AUDIO_BRANDS: readonly AudioBrand[] = PROPOSED.map(b => ({...b,officialWebsite:null,identityStatus:'pending_review',verifiedAt:null,sources:[]}));
