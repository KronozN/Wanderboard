# Provider licensing

Read from each provider's own pages on 27 December 2026. This is a working summary, not legal advice: check the linked terms, and get advice before charging money or showing ads.

| Provider | Can we launch commercially as we are? | What is needed |
|---|---|---|
| Google Places | **No** | Stop keeping place details in saved trips |
| Open-Meteo | **No** | Buy a plan and set `OPEN_METEO_API_KEY` |
| Photon | Not at real traffic | Run our own server and set `PHOTON_URL` |
| Ticketmaster | **Unclear** | Written permission, or leave the key unset |

## Google Places
[Policies](https://developers.google.com/maps/documentation/places/web-service/policies), [service terms](https://cloud.google.com/maps-platform/terms/maps-service-terms)

- Place IDs can be kept indefinitely, and coordinates for up to 30 days. Names, addresses, ratings, hours and photos can't be stored.
- **Open problem:** trips, their earlier versions and saved places keep all of these in the browser. The fix is to store only the place ID with the traveller's own data (times, notes, bookings), and fetch details when a trip is opened. That changes the storage format and adds billed requests, so it belongs with the database design in stage 2.
- Results can be shown without a map, but not with another company's map. The route sketch is not a map.
- "Google Maps" must be credited wherever details appear, and photo authors must be named. Both are done. Google prefers its logo where there is room.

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
- Event details may be stored only for a reasonable period, and must be removed within 24 hours if the owner asks. Saved trips keep them for good, which has the same fix as Google.
- A privacy policy that explains data collection is required. We don't have one yet.
- The default allowance is 5,000 requests a day and 5 a second.
