# Cảnh Báo Thiên Tai Bão Lũ

A flood, landslide and storm map for every commune in Vietnam, together with a reader that turns official bulletins into short, checked messages for one commune. Until 25 December 2026 this project was called Bao Lu Ban (Báo lũ bản).

[Open the app in English](https://quangbinhuni.github.io/bao-lu-ban/en/) · [Bulletin reader in English](https://quangbinhuni.github.io/bao-lu-ban/bulletin/) · [Bản tiếng Việt](README.vi.md)

> **Prototype, December 2026.** A reference tool. It does not replace official warnings. In a real emergency, follow official bulletins and local authorities, and call 112.

## Two parts, one app

| Part | Where | What it does |
| --- | --- | --- |
| Map | `app.js`, `ban-do/`, `maps/` | Shows how dangerous things are now in all 34 provinces and 3,321 communes: flash floods, landslides, river floods, rain, wind, waves, storms, earthquakes. Includes satellite images and a rising-water simulation for three places. |
| Bulletin reader | `ban-tin/`, `bulletin/`, `src/`, `bin/`, `samples/` | Reads a flash-flood and landslide bulletin, drafts a message for one commune, checks the draft against the bulletin, and asks a person to approve it. |

## Two languages, one interface

| Address | Language |
| --- | --- |
| [`/`](https://quangbinhuni.github.io/bao-lu-ban/) | Vietnamese when the device uses Vietnam's time zone, English elsewhere |
| [`/vi/`](https://quangbinhuni.github.io/bao-lu-ban/vi/), [`/ban-tin/`](https://quangbinhuni.github.io/bao-lu-ban/ban-tin/) | Vietnamese |
| [`/en/`](https://quangbinhuni.github.io/bao-lu-ban/en/), [`/bulletin/`](https://quangbinhuni.github.io/bao-lu-ban/bulletin/) | English |

A language chosen with the button always wins and is remembered. The choice is made on the device, without looking up an IP address. Many Windows computers in Vietnam report the Bangkok time zone, so for that zone the page also checks whether the browser lists Vietnamese.

All five pages are written by `tools/pages.mjs` from one template, and every sentence in the code is a Vietnamese and English pair (`ban-do/lang.js`). The four danger levels are always *No danger seen*, *Caution*, *Dangerous* and *Very dangerous*. The emergency text message stays in Vietnamese in both versions, because Vietnamese people have to act on it; the English page shows its meaning.

## Why a bulletin reader

Vietnam's national forecasting center publishes flash-flood and landslide bulletins as PDF files. One bulletin can cover many provinces. The risk level is easy to misread: "Cấp 1; TP. Đà Nẵng: Cấp 2; TP. Huế: Cấp 3" means level 1 everywhere except two cities. Someone in a mountain village needs one sentence about their own commune.

A language model can write that sentence well. It can also change a level, a place or an hour, and here that mistake can hurt people. So this project treats every draft as untrusted, whoever wrote it.

In late October 2025, floods in Quang Tri affected more than 1,200 homes, and 21 landslide sites were recorded (VnEconomy, 31 October 2025).

### What the reader does today

1. **Read:** `src/parse.js` takes the bulletin text and finds the hazards, provinces, communes, risk level for each province, rainfall and end time. If something is missing or contradictory, it refuses the bulletin and says why. It does not guess.
2. **Draft:** a fixed template writes the message. `src/grok.js` can ask Grok for a draft instead.
3. **Check:** `src/check.js` compares the draft with the bulletin in eight ways: level, place, end time, rainfall, hazard, bulletin number, whether the warning is still in force, and whether the text plays the danger down.
4. **Approve:** a draft that fails a check cannot be approved, and approval needs a person's name.

The [reader's page](https://quangbinhuni.github.io/bao-lu-ban/bulletin/) shows all four steps with made-up sample bulletins. Its buttons put a typical mistake into the draft, so you can see which check catches it. The reader sends nothing to anyone.

## The map

- `ban-do/risk.js` holds every threshold. The four levels are the app's own estimate, not the official Vietnamese risk level.
- `ban-do/sources.js` reads the national flash-flood and landslide warnings, Open-Meteo weather, GloFAS rivers, waves, storms (GDACS) and earthquakes (USGS). `ban-do/sky.js` and `ban-do/satellite.js` read satellite images.
- `ban-do/flood.js` simulates rising water in Le Thuy, Dong Ha and Dong Hoi.
- `ban-do/prone.js` draws the flood-prone layer: where river floods seen about once in ten years, and very large rare ones, can reach, plus ground within 2 m of the nearest stream. It is computed ahead for the whole country (`maps/ngap/`, `maps/ngap/xa.json`, made by `tools/ngap.js` in a browser), is not live, and does not change the danger levels. Data: river flood hazard maps and Global Surface Water by the European Commission's Joint Research Centre (CC BY 4.0), and the GLO-30 HAND dataset by the Alaska Satellite Facility, derived from the Copernicus 30 m terrain model.
- `ban-do/fire.js` draws the hot spot layer: places where the VIIRS sensors on NOAA-20 and NOAA-21 saw heat since yesterday, read from NASA GIBS without a key. Points less than 1 km apart are joined and low-confidence points are left out. A tap shows the time, the commune, the land cover (ESA WorldCover 2021, through Microsoft Planetary Computer) and how many of the seven days before were hot there. Heat can come from forest fires, field burning or factories, so this is satellite data, not a forest fire warning, and it does not change the danger levels.
- The emergency button (`ban-do/sos.js`) appears only when the phone has measured its position (error up to 3 km) and the commune there is at one of the two highest levels. It offers a call to 112 first, then a text message with the coordinates. The email channel is a drill and is switched off; no rescue team receives anything from this app.
- `server/Code.gs` is the drill's receiver, a Google Apps Script that only writes to the mailbox of the person who deploys it.

## Run it

You need Node.js 20 or later. There is nothing to install.

```sh
npm test
npm run pages    # after changing text, styles or any file the app keeps offline
npm start    # then open http://localhost:8080 (uses Python 3)
node bin/cli.js samples/nhieu-tinh.txt "Quảng Trị" "Tà Rụt"
```

To get the draft from Grok:

```sh
XAI_API_KEY=... node bin/cli.js samples/nhieu-tinh.txt "Quảng Trị" "Tà Rụt" --grok
```

## What has not been shown yet

Reader:

- The Grok call follows xAI's documentation and is tested with a stand-in reply. It has not been run against the live API.
- It is tested on excerpts from seven real bulletins (August 2026, September 2026, October and November 2025). An AI tool copied them from the PDFs, and nobody has compared them by hand yet. Other layouts may fail.
- You have to paste the text. The program does not read PDF files.
- Within a province, bulletins separate communes into groups with semicolons and do not say what the groups mean. The program keeps the names and does not interpret the groups.
- The checks look for known kinds of mistake. They can miss others, which is why a person must read every message.
- The safety advice in the template needs review by local disaster authorities.

Map:

- River floods come from a global model that runs once a day, not from gauges. There are no reservoir releases, tides or tsunami data.
- The national map reads rain, wind and rivers at about eighty points. Choosing a commune reads that commune itself.
- The flood-prone layer was compared with Sentinel-1 images of seven flooded areas in 2024 and 2025: 97 to 100% of the flood water seen lies inside the coloured area. It also colours 48 to 91% of the low land there, so it is wide on purpose. It ignores dykes, drains and storm surge.
- The hot spot layer depends on about two rounds of satellite passes a day, and data arrives up to three hours later. Small fires, fires under cloud and fires between passes are missed.
- The water levels in the simulation were tuned to the satellite image of 18 October 2020, so agreement with that day is not independent proof.
- When the national warning list answers but names no commune, the page says so with the time it was read. It cannot tell "no warnings" from "the system has stopped", and it says that too. Provinces turn grey only when a source fails or is out of date.
- The national warning list and the Himawari images come from public pages through undocumented addresses. Permission is needed before wide use.
- It has not been tested in a planned way on real phones yet.

## Plan, and where Grok fits

1. Collect past public bulletins and check a test set by hand.
2. Have Grok draft messages for that set, and publish how often it changes the level, place or time, next to other models and the plain template.
3. Use Grok Build to add PDF reading and more bulletin types.
4. Test how well people understand the messages. Then propose a small pilot to communes in Quang Tri. No commune has agreed to one yet.

Messages in Bru-Van Kieu, voice calls and loudspeakers come later, and only with community translators.

## Who

Hoang Anh Vu, MSc in environmental science, lecturer in the Department of Biology and Environment, Institute of Agriculture and Environment, Quang Binh University, Vietnam. Teaching includes hydrology and environmental hazards. Published work includes a GIS study of landslide factors in Phu Loc, Thua Thien Hue, and a flood-risk map of Dong Hoi made with QGIS (2017). [Faculty profile](https://llkh.qbu.edu.vn/llkh/gv-ths-hoang-anh-vu-2/)

This is an individual project. It is not a service of the university or of any government agency. The code was written with an AI coding assistant.

## License and sources

Code: MIT, see [LICENSE](LICENSE). The bulletins belong to their publisher.

Data: National Center for Hydro-Meteorological Forecasting of Vietnam; Open-Meteo (CC BY 4.0, free for non-commercial use with a daily limit); GloFAS and Sentinel-1 (Copernicus); Himawari-9 (Japan Meteorological Agency); NASA GIBS, including VIIRS thermal anomalies; ESA WorldCover 2021 (CC BY 4.0); Copernicus DEM GLO-30; JRC Global Surface Water; Microsoft Planetary Computer; USGS; GDACS. Commune names and borders: thanglequoc/vietnamese-provinces-database 5.2.0 (MIT), original borders from sapnhap.bando.com.vn, updated to 20 September 2026.
