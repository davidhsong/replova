# Homebase scheduling pilot

Homebase authenticates its version 1 API with a bearer key and `Accept: application/vnd.homebase-v1+json`. The customer key is read-only. A Homebase owner on an eligible All-in-One account requests a key under **Settings → API Access → Request API Key**. Homebase reviews the request and shows the key and location UUIDs on the same page after approval. The public price lists $120 per location per month. Trial eligibility for API access is unverified. Write access for partners requires a Homebase representative. [API reference](https://app.joinhomebase.com/api-docs) · [API access FAQ](https://support.joinhomebase.com/s/article/Homebase-API-Overview-Integrations) · [Pricing](https://www.joinhomebase.com/pricing)

| Capability | Documented API | Available to Replova’s account | Verified live |
| --- | --- | --- | --- |
| Locations | `GET /locations`, `GET /locations/{uuid}` | Unverified pending an approved key | No |
| Team roster | `GET /locations/{uuid}/employees` | Unverified pending an approved key | No |
| Roles | Employee `job.default_role` and `job.roles`, plus the shift `role` field | Unverified pending an approved key | No |
| Published shifts | `GET /locations/{uuid}/shifts` exposes `published` and `scheduled` | Unverified pending an approved key | No |
| Open shifts | Same read endpoint exposes `open` and an open-shift filter | Unverified pending an approved key | No |
| Schedule changes | Shifts expose `updated_at`, and `GET /locations/{uuid}/shifts/deleted` documents deletions. Customer keys are read-only. | Read access unverified. Partner writes require separate approval. | No |
| Messaging channels | No public channel-list endpoint identified | Unverified and disabled | No |
| Reading messages | No public message-read endpoint identified | Unverified and disabled | No |
| Posting messages | No public message-post endpoint identified | Unverified and disabled | No |

Set `CONTEXT_HOMEBASE_API_KEY` privately in Vercel Production only after approval. A single verified workspace is allowed when `CONTEXT_HOMEBASE_WORKSPACE` equals its ID and `CONTEXT_HOMEBASE_ENABLED=true`. Connections asks the owner to map one Replova location to one Homebase location and supply the exact scheduled lead role. Sync replaces the roster and published, assigned shifts in a bounded window only after all pages succeed. The snapshot keeps the provider location’s time zone and expires for routing after 12 hours. A sync failure preserves the previous snapshot and its original timestamp.

Ask Replova uses a matching pickup complaint in the selected or explicitly named location. Prepare plan uses the linked pickup complaint and creates a draft internal workspace task for owner review. Both show published shift coverage and the last successful sync time. If leads overlap, coverage is stale, or nobody is listed, the workflow asks the owner to verify coverage. It uses scheduled coverage and excludes attendance, wages, payroll, contact details, and shift notes. Homebase messaging stays disabled pending documentation and account entitlements.
