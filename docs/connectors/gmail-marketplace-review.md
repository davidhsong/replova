# Replova Gmail Marketplace review packet

**Status: Unsaved, pending a business mailing address.** Public listing work is paused. Google requires a trader mailing address to save the draft. Keep the owner's home address private. The existing HTTP deployment and verified Netlify settings remain in place.

## App configuration

| Field | Value |
| --- | --- |
| Cloud project | Replova Connectors Production, `replova-connectors-production`, number `564764701308` |
| Integration | Google Workspace add-on, HTTP deployment `replova-gmail-production` |
| Distribution | Public, Individual and Admin Install |
| Developer | Replova |
| App name | Replova |
| Short description | Share a selected Gmail message with your Replova workspace and cite it in Ask Replova. |
| Support | https://www.replova.app/help |
| Privacy | https://www.replova.app/privacy |
| Terms | https://www.replova.app/terms |

Listing description:

> Open a Gmail message and select Add to Replova. Choose an eligible workspace and confirm sharing. Replova saves a snapshot of that message for workspace answers and citations. A citation opens the original in Gmail. Manage or remove a saved snapshot in Replova Connections. Access requires an eligible verified Replova workspace owner account. The add-on uses the current message after confirmation and sends no mail.

Use the [HTTP manifest](gmail-production-manifest.json). The open, choose, and share actions use `https://www.replova.app/api/connectors/gmail/` with the respective action suffix. The manifest requests `gmail.addons.execute`, `userinfo.email`, and `gmail.addons.current.message.action`. Review photos, email, project numbers and reporter identifiers for unintended personal data before submission.

## Reviewer exercise

Provide a dedicated synthetic Gmail/Replova test identity and an approved synthetic workspace privately in the review form. Check the configured production access gate actually accepts the reviewer identity before relying on those instructions. Create a single test email named **Replova Gmail Marketplace Sample** with the body **The test phrase is Silver Maple.** The expected receipt and no-op on re-sharing can be checked without invoking a paid model.

1. Sign in to Replova, open Connections, and verify the synthetic workspace has no selected Gmail sources.
2. Open that one email in Gmail. Open Replova in the sidebar and check the Replova card. Recheck that opening alone creates no snapshot.
3. Click **Add to Replova**, choose the synthetic workspace, then click **Confirm sharing**.
4. Return to Replova Connections and verify exactly one **Ready** source with the test subject. Share the same email again and verify one source. Open the original link from the source or its inspected citation and verify the same Gmail message.
5. Remove the snapshot from Connections and verify that it disappears and its saved-source citation no longer resolves.

## Assets and submission

Upload the [32px](gmail-marketplace-assets/replova-32.png) and [128px](gmail-marketplace-assets/replova-128.png) icons, the [48px](gmail-marketplace-assets/replova-48.png) and [96px](gmail-marketplace-assets/replova-96.png) web-app variants, and the [220 × 140 card](gmail-marketplace-assets/replova-card-220x140.png). All use the existing Replova brand and are exported in the requested size.

When listing work resumes, capture one or more genuine 1280 × 800 screenshots with synthetic data showing the Gmail add-on, share confirmation, and the Ready source. The real Gmail screenshot and reviewer credentials are pending. Save the draft after the owner supplies a business mailing address and authorizes resuming the listing. Obtain publication approval after the canonical backend, access, and privacy flows pass. [Google listing requirements](https://developers.google.com/workspace/marketplace/create-listing) · [Google app review](https://developers.google.com/workspace/marketplace/about-app-review)
