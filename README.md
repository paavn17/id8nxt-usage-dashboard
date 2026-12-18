# Usage Monitor

A morning dashboard for an operations lead reviewing 30 days of traffic across eight services. The default view flags **search** for investigation. Its error rate rose from 0.84% on October 17–23 to 2.70% on October 24–30.

## Run locally

With Node.js 20 or newer, run this from the repository root and open [http://localhost:3000](http://localhost:3000). There are no dependencies to install or credentials to configure.

```sh
npm start
```

Run `npm test` to check data cleanup, date boundaries, weighted rates, and the weekly comparison.

## Use the dashboard

- The service and inclusive date filters update the summary, chart, and breakdown. Click a service name to drill in. Search narrows the breakdown by service name or region.
- Total requests gives traffic context. Failed requests shows the volume of failures. Error rate divides total failures by total requests, so busier days contribute in proportion to their traffic. The table ranks services by failed requests.
- The banner compares the final seven days of the selected interval with the preceding seven. It highlights the largest positive percentage-point change among services with both weeks present. The banner is hidden when the selection has fewer than 14 days or there is no eligible increase.
- Days reported and the expandable coverage note show gaps in the selected data. A missing day breaks the line in a single-service chart. Amber dots show dates where an aggregate rate uses partial coverage.
- Hover or tap the main chart to inspect a day. Use the chart slider to move through dates with the keyboard.

## Data handling

The bundled input is the original [assignment dataset](https://hiring.id8devhub.com/datasets/service-usage.json). `GET /api/usage` serves the cleaned rows, date bounds, service/region pairs, and cleanup counts.

| What I found | How the app handles it |
| --- | --- |
| Duplicate `payments-api` record on October 12 | Keep one copy. |
| Mixed capitalization and conflicting `payments-api` records on October 19 | Normalize service names before matching on date, service, and region. Exclude both conflicting records because the source gives no way to choose between them. |
| Missing `web-gateway` record on October 19 | Leave the gap visible alongside the payments gap. Compute totals from the 238 usable daily records out of 240 expected. |
| Two missing latency values and one negative cost | Return these values as `null` in the API and retain the request and error counts from those rows. |

## With more time

I would incorporate service-specific error budgets so the morning signal ranks changes by operational severity. The current rule ranks by percentage-point increase.
