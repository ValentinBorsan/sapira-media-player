# Reaudit telecomandă și build desktop — 2026-12-21

## Domeniu

Modificările recente ale telecomenzii LAN: sincronizarea Classic/Pure și a temei, secțiunile Music/Radio/Jamendo/Stories/Podcasturi/Cinema, navigația cu săgeți și OK în grila TV și în listele media, plus pachetul macOS ARM64. Restul aplicației nu a fost retestat funcțional în acest audit; constatările din `SAPIRA_FULL_AUDIT.md` rămân separate.

## Rezultat

| Verificare | Rezultat |
| --- | --- |
| `npm run typecheck` | PASS |
| `npm run build` | PASS, avertismentul existent pentru chunkul PDF mare |
| `node --test tests/*.test.mjs` | 15 PASS; testul Connect a primit `listen EPERM` în sandbox |
| `node --test tests/connect.test.mjs` cu acces local | PASS; totalul testelor disponibile este 16/16 |
| Test HTTP local al serverului LAN | PASS: stare JSON, `openPodcasts` livrat handlerului, acțiune invalidă respinsă cu 400 |
| Pagina LAN în Electron | PASS: Pure/Emerald/Română afișate, click pe Podcasturi livrat efectiv serverului |
| Pachet macOS ARM64 | PASS: aplicația, DMG și ZIP verificate de hookurile proiectului |
| Telefon real + redare media reală | NEEXECUTAT |

## Trasee inspectate

- Butoanele telefonului trimit acțiuni validate prin serverul LAN către renderer. `openPodcasts` selectează explicit subtabul podcast, indiferent de ultimul subtab Stories.
- Grila TV păstrează selecția separat de focusul DOM, astfel încât OK activează cardul evidențiat.
- În ferestrele de conținut, săgețile prioritizează elementele marcate pentru redare: piese în Library, coadă și Jamendo; posturi Radio; podcasturi, episoade, cărți audio și capitole. OK folosește acțiunea existentă a elementului. Focusul este evidențiat vizual.
- Music de pe telefon deschide biblioteca filtrată la audio. Podcasturi este separat de Stories și deschide direct subtabul podcast.
- În timpul reauditului, butonul Înapoi din coada deschisă nu avea efect. Corecția închide coada când nu există alt dialog activ.
- Când o listă se încarcă după navigarea prin antet, selecția veche este resetată la trecerea către elementele media.

## Pachet local

Director: `release/local-audit-2026-12-21/`.

| Fișier | SHA-256 |
| --- | --- |
| `Sapira-Media-Player-0.6.0-arm64.dmg` | `91b72fb1a99a27473ef73acf313e4652f08645c50066ab67f4c3c797073b6f70` |
| `Sapira Media Player-0.6.0-arm64-mac.zip` | `a80db018cb912ac2150670788f1f8f9c9b669c09891f3f0a25be20d503acdb2f` |

Aplicația este semnată ad hoc cu Hardened Runtime. Pachetul nu este notarizat și nu a fost publicat. Hookurile de verificare au validat arhitectura ARM64, identificatorul, versiunea, semnătura, DMG-ul și ZIP-ul.

## Limită de evidență

Nu s-a efectuat o sesiune end-to-end pe telefon conectat la aceeași rețea și nu s-a verificat redarea efectivă a unui fișier local, flux Jamendo, post Radio sau episod de podcast din pachetul instalat. Testul LAN și pagina Electron validează transportul și dispecerizarea; testele de navigație validează selecția în DOM simulat. Acestea nu substituie testul GUI pe dispozitiv.
