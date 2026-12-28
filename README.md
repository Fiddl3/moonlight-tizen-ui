# Moonlight Tizen Custom UI

Custom Polish console-style UI overlay for **Moonlight** on **Samsung Smart TVs (Tizen OS 5.5+)**, packaged automatically as `Moonlight-Custom.wgt` via GitHub Actions.

> **Attribution & License:** Built on top of the WebAssembly port [`OneLiberty/moonlight-chrome-tizen`](https://github.com/OneLiberty/moonlight-chrome-tizen) (`ghcr.io/oneliberty/moonlight-chrome-tizen:samsung_wasm`). Licensed under **GNU GPL-3.0**.

## Funkcje / Features

- Ciemny, konsolowy interfejs w języku polskim (paleta `#0b0f19` / `#1a2744`, akcent `#38bdf8`).
- Zoptymalizowana nawigacja pilotem TV (D-pad / OK / Wstecz / górny pasek szybkich akcji).
- Automatyczna walidacja składni (`node --check`) oraz zgodności z **ES2017** (brak operatorów `?.` i `??` wymaganych przez **Chromium 69** na Tizen 5.5).
- Przezroczysta warstwa wideo (`body.streaming`) dla sprzętowego dekodera Tizen.
- Podgląd i testowanie interfejsu w przeglądarce (`mockup.html` + `mockup-bridge.js`).

## Automatyczne budowanie (GitHub Actions)

Workflow `.github/workflows/build-wgt.yml`:
1. Rozpakowuje bazowy `Moonlight.wgt` z obrazu `ghcr.io/oneliberty/moonlight-chrome-tizen:samsung_wasm`.
2. Usuwa stare podpisy (`author-signature.xml`, `signature1.xml`) i nakłada zmodyfikowane pliki UI (`index.html`, `static/css/style.css`, `static/js/utils.js`, `platform/*.js`).
3. Weryfikuje składnię JS i brak tokenów ES2020.
4. Pakuje i podpisuje nowy plik `Moonlight-Custom.wgt` przy użyciu Tizen CLI oraz generuje `SHA256SUMS.txt`.
5. Dla tagów `v*` publikuje gotowy plik w **GitHub Releases**.

## Instalacja na TV (SDB)

Pobierz `Moonlight-Custom.wgt` z zakładki **Releases** albo użyj lokalnego skryptu [`build-and-deploy.sh`](./build-and-deploy.sh):

```bash
./build-and-deploy.sh <IP_TELEWIZORA>
```

Wymaga włączonego **Developer Mode** na telewizorze Samsung oraz działającego `podman` (lub `docker`) na hoście instalującym.
