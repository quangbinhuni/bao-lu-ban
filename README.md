# Bao Lu Ban (Báo lũ bản)

Turns Vietnamese flash-flood and landslide bulletins into short messages for one commune, and checks every message against the bulletin before a person approves it.

[Bản tiếng Việt](README.vi.md)

> **Prototype, December 2026.** It has no users and sends nothing to anyone. In a real emergency, follow official bulletins and local authorities.

## Why

Vietnam's national forecasting center publishes flash-flood and landslide bulletins as PDF files. One bulletin can cover many provinces. The risk level is easy to misread: "Cấp 1; TP. Đà Nẵng: Cấp 2; TP. Huế: Cấp 3" means level 1 everywhere except two cities. Someone in a mountain village needs one sentence about their own commune.

A language model can write that sentence well. It can also change a level, a place or an hour, and here that mistake can hurt people. So this project treats every draft as untrusted, whoever wrote it.

In late October 2025, floods in Quang Tri affected more than 1,200 homes, and 21 landslide sites were recorded (VnEconomy, 31 October 2025).

## What works today

1. **Read:** `src/parse.js` takes the bulletin text and finds the hazards, provinces, communes, risk level for each province, rainfall and end time. If something is missing or contradictory, it refuses the bulletin and says why. It does not guess.
2. **Draft:** a fixed template writes the message. `src/grok.js` can ask Grok for a draft instead.
3. **Check:** `src/check.js` compares the draft with the bulletin in eight ways: level, place, end time, rainfall, hazard, bulletin number, whether the warning is still in force, and whether the text plays the danger down.
4. **Approve:** a draft that fails a check cannot be approved, and approval needs a person's name.

The web page shows all four steps with made-up sample bulletins. Its buttons put a typical mistake into the draft, so you can see which check catches it.

## Run it

You need Node.js 20 or later. There is nothing to install.

```sh
npm test
npm start    # then open http://localhost:8080 (uses Python 3)
node bin/cli.js samples/nhieu-tinh.txt "Quảng Trị" "Tà Rụt"
```

To get the draft from Grok:

```sh
XAI_API_KEY=... node bin/cli.js samples/nhieu-tinh.txt "Quảng Trị" "Tà Rụt" --grok
```

## What has not been shown yet

- The Grok call follows xAI's documentation and is tested with a stand-in reply. It has not been run against the live API.
- The reader is tested on excerpts from seven real bulletins (August 2026, September 2026, October and November 2025). An AI tool copied them from the PDFs, and nobody has compared them by hand yet. Other layouts may fail.
- You have to paste the text. The program does not read PDF files.
- Within a province, bulletins separate communes into groups with semicolons and do not say what the groups mean. The program keeps the names and does not interpret the groups.
- The checks look for known kinds of mistake. They can miss others, which is why a person must read every message.
- The safety advice in the template needs review by local disaster authorities.

## Plan, and where Grok fits

1. Collect past public bulletins and check a test set by hand.
2. Have Grok draft messages for that set, and publish how often it changes the level, place or time, next to other models and the plain template.
3. Use Grok Build to add PDF reading and more bulletin types.
4. Test how well people understand the messages. Then propose a small pilot to communes in Quang Tri. No commune has agreed to one yet.

Messages in Bru-Van Kieu, voice calls and loudspeakers come later, and only with community translators.

## Who

Hoang Anh Vu, MSc in environmental science, lecturer in the Department of Biology and Environment, Institute of Agriculture and Environment, Quang Binh University, Vietnam. Teaching includes hydrology and environmental hazards. Published work includes a GIS study of landslide factors in Phu Loc, Thua Thien Hue, and a flood-risk map of Dong Hoi made with QGIS (2017). [Faculty profile](https://llkh.qbu.edu.vn/llkh/gv-ths-hoang-anh-vu-2/)

This is an individual project. It is not a service of the university or of any government agency. The first version of the code was written with an AI coding assistant.

## License

MIT, see [LICENSE](LICENSE). The bulletins belong to their publisher.
