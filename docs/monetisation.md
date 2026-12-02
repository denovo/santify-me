# Optional sponsorship

Santa-ify Me! keeps the core promise: no accounts, no uploads, no face data leaving the device.
Monetisation is therefore a **quiet sponsorship slot**, not behavioural advertising inside the camera flow.

## Enabling ads

The slot is opt-in. It is hidden by default and can be enabled with either:

- `?ad=sponsor` — the built-in, tracker-free sponsorship card
- `?ad=ethicalads` — EthicalAds, when `ETHICALADS_PUBLISHER` is configured

The choice is stored in `localStorage` under `santify-ad`. Dismissing the card sets it to `hidden`.

The card is only shown on the welcome and results screens, never over the camera preview or while
tracking/exporting. It uses the existing paper-cut palette and a single dismissible card.

## Networks considered

| Option | Fit | Notes |
| --- | --- | --- |
| Direct sponsor link | Best | No SDK, no tracking, no approval; needs a sponsor. |
| EthicalAds | Good | Contextual developer ads, no tracking, 70% revenue share, $50 minimum payout. Needs publisher approval and currently expects ~50k monthly pageviews. |
| Google AdSense | Possible later | No formal traffic minimum, but approval is a content review; injected display ads would hurt the design and privacy promise. |
| Carbon Ads | Later | Tasteful developer ads, but hand-picked/waistlisted and better for established sites. |
| BuySellAds | Later | Premium direct deals; realistically needs tens of thousands of users. |

For a small, privacy-first tool, start with the direct sponsor card or an EthicalAds slot once eligible.
Do not add Google anchor ads to the camera screen.
