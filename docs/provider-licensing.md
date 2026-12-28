# Provider licensing

Read from each provider's own pages on 27 December 2026. This is a working summary, not legal advice: check the linked terms, and get advice before charging money or showing ads.

| Provider | Can we launch commercially as we are? | What is needed |
|---|---|---|
| Google Places | Yes, as far as storage goes | Set a billing quota, and publish terms of use and a privacy policy |
| Open-Meteo | **No** | Buy a plan and set `OPEN_METEO_API_KEY` |
| Photon | Not at real traffic | Run our own server and set `PHOTON_URL` |
| Ticketmaster | **Unclear** | Written permission, or leave the key unset |

## Google Places
[Policies](https://developers.google.com/maps/documentation/places/web-service/policies), [service terms](https://cloud.google.com/maps-platform/terms/maps-service-terms)

- Place IDs can be kept indefinitely, and coordinates for up to 30 days. Names, addresses, ratings, hours and photos can't be stored.
- Trips, their earlier versions and saved places keep only place IDs with the traveller's own data (times, notes, bookings). Details are fetched when a trip is opened and kept in memory for up to an hour. Trips saved by earlier releases are converted the next time the app is opened.
- Results can be shown without a map, but not with another company's map. The route sketch is not a map.
- "Google Maps" must be credited wherever details appear, and photo authors must be named. Both are done. Google prefers its logo where there is room.

### Routes API
[Policies](https://developers.google.com/maps/documentation/routes/policies), read on 28 December 2026

- Travel times can't be stored, so saved trips hold only start times. Those the traveller accepts can be based on Google's times: ask a lawyer whether that is fine.
- Results can be shown without a map, but not with another company's map. "Google Maps" must be credited, and walking routes need a warning. Both are done.
- Positions from Google Places shouldn't be sent to another company's routing service: the terms forbid using them outside Google's services.
- Each leg is a billed request, and two where there is no public transport.

## Open-Meteo
[Terms](https://open-meteo.com/en/terms), [pricing](https://open-meteo.com/en/pricing), [licence](https://open-meteo.com/en/licence)

- The free server is for non-commercial use only. Subscriptions or advertising make an app commercial.
- Setting `OPEN_METEO_API_KEY` switches to the commercial server. No other change is needed.
- Credit with a link is required next to the data, even on a paid plan. Done.

## Photon and OpenStreetMap
[Photon](https://github.com/komoot/photon), [OpenStreetMap copyright](https://www.openstreetmap.org/copyright)

- The public server is for occasional searches, may be throttled and has no availability promise. It does not mention commercial use.
- Setting `PHOTON_URL` switches to our own server. A worldwide one needs about 95 GB of disk, and 64 GB of memory is recommended. A hosted geocoder is the alternative.
- OpenStreetMap must be credited. Done, under the destination search.

## Ticketmaster
[Terms of use](https://developer.ticketmaster.com/support/terms-of-use/)

- The terms forbid deriving revenue from the API. We found no exception, so ask Ticketmaster before using it in a paid or ad-supported product.
- Event details may be stored only for a reasonable period, and must be removed within 24 hours if the owner asks. Trips don't store them: they are looked up when a trip is opened.
- A privacy policy that explains data collection is required. Ours is a draft: `docs/privacy-policy-draft.md`.
- The default allowance is 5,000 requests a day and 5 a second.

## Transport alerts
Read on 28 December 2026.

| Source | Licence | State |
|---|---|---|
| [Translink, Queensland](https://translink.com.au/about-translink/open-data) | CC BY 4.0 | In use |
| [Transport Victoria](https://opendata.transport.vic.gov.au/dataset/gtfs-realtime) | CC BY 4.0 | Built, needs a key |
| [Transport for NSW](https://opendata.transport.nsw.gov.au/datalicence) | CC BY 4.0 | Not built: needs a key, to see how its alerts name lines |

- CC BY 4.0 allows commercial use with credit. The trip page shows it.
- `data/transit/` is made from the same operators' timetables, under the same licence.

**Not used**
- NSW National Parks alerts: no licence found, and the feed had not been rebuilt for two months.
- Bureau of Meteorology warnings: need permission or a paid licence for commercial use.
