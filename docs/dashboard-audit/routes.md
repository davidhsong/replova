# Dashboard route and interaction register

The 27 file-backed paths below share the request identity, location selection, trial gate, terms modal and failure boundary from [app/dashboard/layout.tsx](../../app/dashboard/layout.tsx). A directory employee has no implied login or mutation rights. The primary navigation, chat, search, activity and account controls mount outside individual page files. Developer visibility, recruiting authorization, subscription gates and optional integrations are separate conditions.

Read each entry alongside the [API and SQL inventory](dependencies.md). Dependency lists include local imports from the route entry in all branches, including shared helper exports. Client endpoints also have their own server-side data dependencies. The lists are conservative source inventories and do not count queries made by a single render. A failed API can produce a successful page response.

## `/dashboard`

Owners reviewing the selected dates and locations. The command center links metric changes to matching feedback and candidate issues. Filter dates, switch locations, inspect ratings and open supporting feedback.

Fully implemented for stored feedback. The legacy overview is also reachable. A range, location or source change can alter the denominator. Make this visible on drill-through. Returning from another shell can change the selected scope.

- **Entry** [app/dashboard/page.tsx](../../app/dashboard/page.tsx).
- **Rendered headings** Command center, Customer experience, Ratings over time, What changed in customer feedback, Communication, Quality, What customers mention, Where to focus next, Review wait times with the team.
- **Controls in main content** Custom dates, Location, Date range, View evidence →, Hide graph, 4–5 stars, 3 stars, 1–2 stars, Read related feedback →, Quality, Customer support, Wait times, Communication, It took a while before someone could help me. →, Read supporting comments →.
- **Components in the route tree** [app/dashboard/AutoDismissBanner.tsx](../../app/dashboard/AutoDismissBanner.tsx), [app/dashboard/CopyButton.tsx](../../app/dashboard/CopyButton.tsx), [app/dashboard/DemoMode.tsx](../../app/dashboard/DemoMode.tsx), [app/dashboard/PilotOverview.tsx](../../app/dashboard/PilotOverview.tsx), [app/dashboard/PilotSetup.tsx](../../app/dashboard/PilotSetup.tsx), [app/dashboard/PostReplyButton.tsx](../../app/dashboard/PostReplyButton.tsx), [app/dashboard/ReviewList.tsx](../../app/dashboard/ReviewList.tsx), [app/dashboard/WorkspaceEmptyState.tsx](../../app/dashboard/WorkspaceEmptyState.tsx), [app/dashboard/reviews/page.tsx](../../app/dashboard/reviews/page.tsx), [components/HeadingText.tsx](../../components/HeadingText.tsx), [components/brand/EditorialTitle.tsx](../../components/brand/EditorialTitle.tsx), [components/brand/ReplovaLoading.tsx](../../components/brand/ReplovaLoading.tsx), [components/dashboard/StatTile.tsx](../../components/dashboard/StatTile.tsx), [components/dashboard/shell/DashboardNavigation.tsx](../../components/dashboard/shell/DashboardNavigation.tsx), [components/dashboard/shell/FeedbackTrend.tsx](../../components/dashboard/shell/FeedbackTrend.tsx), [components/dashboard/workspace/CardLoading.tsx](../../components/dashboard/workspace/CardLoading.tsx), [components/dashboard/workspace/Charts.tsx](../../components/dashboard/workspace/Charts.tsx), [components/dashboard/workspace/DashboardFilters.tsx](../../components/dashboard/workspace/DashboardFilters.tsx), [components/dashboard/workspace/DeviceChartPoints.tsx](../../components/dashboard/workspace/DeviceChartPoints.tsx), [components/dashboard/workspace/FilterMenus.tsx](../../components/dashboard/workspace/FilterMenus.tsx), [components/dashboard/workspace/TrendChart.tsx](../../components/dashboard/workspace/TrendChart.tsx), [components/dashboard/workspace/ViewParts.tsx](../../components/dashboard/workspace/ViewParts.tsx), [components/dashboard/workspace/WorkspaceOverview.tsx](../../components/dashboard/workspace/WorkspaceOverview.tsx), [components/icons.tsx](../../components/icons.tsx).
- **Client/API paths** `/api/post-reply`, `/api/reviews/mark-replied`.
- **Server actions in imported modules** —.
- **Data collections** [accounts](../../supabase/migrations/005_accounts_multi_location.sql), [business_workspaces](../../supabase/migrations/027_business_workspace_foundation.sql), [issue_playbooks](../../supabase/migrations/034_tap_feedback.sql), [reputation_scores](../../supabase/migrations/001_core_schema.sql), [restaurants](../../supabase/migrations/000_base_schema.sql), [reviews](../../supabase/migrations/000_base_schema.sql), [tap_analysis_locations](../../supabase/migrations/037_scoped_tap_analysis.sql), [tap_feedback](../../supabase/migrations/034_tap_feedback.sql), [tap_placards](../../supabase/migrations/034_tap_feedback.sql).
- **Database functions** [dashboard_summary](../../supabase/migrations/056_historical_yelp_feedback.sql), [dashboard_theme_timelines](../../supabase/migrations/060_dashboard_theme_timelines.sql), [provision_replova_account_workspace](../../supabase/migrations/028_account_first_onboarding.sql), [tap_flow_period](../../supabase/migrations/044_automatic_feedback_analysis.sql), [tap_placement_report](../../supabase/migrations/043_feedback_placements.sql).
- **Model boundary** No model call in the page import graph. API-mediated generation, where available, is described above and in the [AI audit](architecture.md).
- **Accessibility scan** No tagged axe violations in either captured default state.
- **Screens** [1440 px](workspace-1440.jpg) · [390 px](workspace-390.jpg).

## `/dashboard/applicants`

Recruiting administrators review private applications. Search and filter by role, status or sponsorship, inspect a submission, change its status, save private notes and download the submitted résumé using the authenticated endpoint.

Fully implemented with a separate allowlist. The fixture reached the empty pipeline. Private résumé download, populated split view and notes were inspected in source. A zero-count queue affords little explanation of the selected detail pane.

- **Entry** [app/dashboard/applicants/page.tsx](../../app/dashboard/applicants/page.tsx).
- **Rendered headings** Applicant pipeline.
- **Controls in main content** Search applicants, Filter by status, Filter by role, Filter by sponsorship.
- **Components in the route tree** [app/dashboard/applicants/ApplicantsClient.tsx](../../app/dashboard/applicants/ApplicantsClient.tsx), [components/HeadingText.tsx](../../components/HeadingText.tsx), [components/icons.tsx](../../components/icons.tsx).
- **Client/API paths** `/api/careers/applications/`.
- **Server actions in imported modules** —.
- **Data collections** [career_admins](../../supabase/migrations/016_career_admins.sql), [career_applications](../../supabase/migrations/015_career_applicant_tracking.sql).
- **Database functions** —.
- **Model boundary** No model call in the page import graph. API-mediated generation, where available, is described above and in the [AI audit](architecture.md).
- **Accessibility scan** No tagged axe violations in either captured default state.
- **Screens** [1440 px](workspace-applicants-1440.jpg) · [390 px](workspace-applicants-390.jpg).

## `/dashboard/assistant`

Workspace owner asks about scoped feedback and team mentions, follows suggested questions and sources, starts a new chat, and changes location or date. The conversation is mounted by the shared shell outside the route's main form controls.

Fully implemented as scoped Q&A. General business investigation is partial. Free text in a response cannot dispatch work. The nearly empty conversation canvas gives the composer prominence, but dates and location sit far from it on desktop.

- **Entry** [app/dashboard/assistant/page.tsx](../../app/dashboard/assistant/page.tsx).
- **Rendered headings** Ask Replova.
- **Controls in main content** Custom dates, Location, Date range.
- **Components in the route tree** [components/brand/ReplovaLoading.tsx](../../components/brand/ReplovaLoading.tsx), [components/dashboard/shell/DashboardNavigation.tsx](../../components/dashboard/shell/DashboardNavigation.tsx), [components/dashboard/workspace/CardLoading.tsx](../../components/dashboard/workspace/CardLoading.tsx), [components/dashboard/workspace/DashboardFilters.tsx](../../components/dashboard/workspace/DashboardFilters.tsx), [components/dashboard/workspace/FilterMenus.tsx](../../components/dashboard/workspace/FilterMenus.tsx), [components/dashboard/workspace/ViewParts.tsx](../../components/dashboard/workspace/ViewParts.tsx).
- **Client/API paths** —.
- **Server actions in imported modules** —.
- **Data collections** [accounts](../../supabase/migrations/005_accounts_multi_location.sql), [business_workspaces](../../supabase/migrations/027_business_workspace_foundation.sql), [restaurants](../../supabase/migrations/000_base_schema.sql), [tap_feedback](../../supabase/migrations/034_tap_feedback.sql), [tap_placards](../../supabase/migrations/034_tap_feedback.sql).
- **Database functions** [dashboard_summary](../../supabase/migrations/056_historical_yelp_feedback.sql), [dashboard_theme_timelines](../../supabase/migrations/060_dashboard_theme_timelines.sql), [provision_replova_account_workspace](../../supabase/migrations/028_account_first_onboarding.sql), [tap_flow_period](../../supabase/migrations/044_automatic_feedback_analysis.sql), [tap_placement_report](../../supabase/migrations/043_feedback_placements.sql).
- **Model boundary** No model call in the page import graph. API-mediated generation, where available, is described above and in the [AI audit](architecture.md).
- **Accessibility scan** No tagged axe violations in either captured default state.
- **Screens** [1440 px](workspace-assistant-1440.jpg) · [390 px](workspace-assistant-390.jpg).

## `/dashboard/billing`

Account owner checks trial or subscription, renewal, plan limits and location usage. View inclusions, contact support, open hosted checkout or the portal and choose a plan.

Fully implemented hosted handoff in source. External payment and webhook settlement were outside the render. Current trial rendered. The scope of billing is the whole account even when a location is shown in the shell.

- **Entry** [app/dashboard/billing/page.tsx](../../app/dashboard/billing/page.tsx).
- **Rendered headings** Billing, Subscription, Current plan Free trial, Plan usage, Change plan, Starter, Growth Current plan, Agency, Billing help, Contact support.
- **Controls in main content** Add payment method, Downgrade to Starter, What’s included, Upgrade to Agency, Email support.
- **Components in the route tree** [components/HeadingText.tsx](../../components/HeadingText.tsx), [components/LegalLayout.tsx](../../components/LegalLayout.tsx), [components/MarketingChrome.tsx](../../components/MarketingChrome.tsx), [components/RefundPolicySections.tsx](../../components/RefundPolicySections.tsx), [components/brand/ReplovaLogo.tsx](../../components/brand/ReplovaLogo.tsx), [components/icons.tsx](../../components/icons.tsx), [components/marketing/DropdownInteraction.tsx](../../components/marketing/DropdownInteraction.tsx), [components/marketing/FooterSocials.tsx](../../components/marketing/FooterSocials.tsx), [components/marketing/IndustryBooking.tsx](../../components/marketing/IndustryBooking.tsx), [components/marketing/MobileMarketingNav.tsx](../../components/marketing/MobileMarketingNav.tsx), [components/marketing/NavDestination.tsx](../../components/marketing/NavDestination.tsx), [components/marketing/NavItemIcon.tsx](../../components/marketing/NavItemIcon.tsx), [components/marketing/ProductNavGroups.tsx](../../components/marketing/ProductNavGroups.tsx), [components/marketing/RollingLabel.tsx](../../components/marketing/RollingLabel.tsx).
- **Client/API paths** `/api/billing-portal`, `/api/create-checkout`.
- **Server actions in imported modules** —.
- **Data collections** [accounts](../../supabase/migrations/005_accounts_multi_location.sql), [business_workspaces](../../supabase/migrations/027_business_workspace_foundation.sql), [competitors](../../supabase/migrations/001_core_schema.sql), [restaurants](../../supabase/migrations/000_base_schema.sql).
- **Database functions** [provision_replova_account_workspace](../../supabase/migrations/028_account_first_onboarding.sql).
- **Model boundary** No model call in the page import graph. API-mediated generation, where available, is described above and in the [AI audit](architecture.md).
- **Accessibility scan** No tagged axe violations in either captured default state.
- **Screens** [1440 px](workspace-billing-1440.jpg) · [390 px](workspace-billing-390.jpg).

## `/dashboard/competitors`

Eligible Growth or Agency owner sees rank, searches Places after debounce, discovers nearby competitors, adds or removes entries and compares snapshots. Empty and slot-limit states depend on active location and entitlement.

Fully implemented provider-dependent path. Discovery failed in the isolated fixture and the list retained the owner row. An integration failure can resemble an empty market. Mobile comparison needs horizontal reading even when the document fits.

- **Entry** [app/dashboard/competitors/page.tsx](../../app/dashboard/competitors/page.tsx).
- **Rendered headings** Competitors.
- **Controls in main content** Search Google Places for a competitor, Auto-discover nearby.
- **Components in the route tree** [components/HeadingText.tsx](../../components/HeadingText.tsx), [components/icons.tsx](../../components/icons.tsx).
- **Client/API paths** `/api/competitors`, `/api/competitors/auto-discover`, `/api/competitors/comparison`, `/api/competitors/search`, `/api/restaurant`.
- **Server actions in imported modules** —.
- **Data collections** —.
- **Database functions** —.
- **Model boundary** No model call in the page import graph. API-mediated generation, where available, is described above and in the [AI audit](architecture.md).
- **Accessibility scan** 390 px — scrollable-region-focusable (1).
- **Screens** [1440 px](workspace-competitors-1440.jpg) · [390 px](workspace-competitors-390.jpg).

## `/dashboard/devices`

Owner manages location-scoped device inventory, opens setup, edits names or placements, sorts rows, drills into device activity and compares volume by device and product. Some physical metrics require configured estimates.

Fully implemented directory and setup, partial physical verification in a browser. Device activity means recorded submissions. Estimated metrics should stay labelled. Separate product setup pages repeat editing and issuance controls.

- **Entry** [app/dashboard/devices/page.tsx](../../app/dashboard/devices/page.tsx).
- **Rendered headings** Live devices, Feedback trends by device, Feedback by device type, Device directory, Placements to check.
- **Controls in main content** Custom dates, Location, Date range, Device type, Device, Activity, ＋ Add device, Hide graph, Sort devices, Reception Tap →, Edit Reception Tap.
- **Components in the route tree** [components/brand/EditorialTitle.tsx](../../components/brand/EditorialTitle.tsx), [components/brand/ReplovaLoading.tsx](../../components/brand/ReplovaLoading.tsx), [components/dashboard/shell/DashboardNavigation.tsx](../../components/dashboard/shell/DashboardNavigation.tsx), [components/dashboard/workspace/CardLoading.tsx](../../components/dashboard/workspace/CardLoading.tsx), [components/dashboard/workspace/Charts.tsx](../../components/dashboard/workspace/Charts.tsx), [components/dashboard/workspace/DashboardFilters.tsx](../../components/dashboard/workspace/DashboardFilters.tsx), [components/dashboard/workspace/DeviceBusy.tsx](../../components/dashboard/workspace/DeviceBusy.tsx), [components/dashboard/workspace/DeviceChartPoints.tsx](../../components/dashboard/workspace/DeviceChartPoints.tsx), [components/dashboard/workspace/DeviceEdit.tsx](../../components/dashboard/workspace/DeviceEdit.tsx), [components/dashboard/workspace/DeviceEstimates.tsx](../../components/dashboard/workspace/DeviceEstimates.tsx), [components/dashboard/workspace/DeviceSetup.tsx](../../components/dashboard/workspace/DeviceSetup.tsx), [components/dashboard/workspace/DeviceSetupMenus.tsx](../../components/dashboard/workspace/DeviceSetupMenus.tsx), [components/dashboard/workspace/DeviceSetupParts.tsx](../../components/dashboard/workspace/DeviceSetupParts.tsx), [components/dashboard/workspace/FilterMenus.tsx](../../components/dashboard/workspace/FilterMenus.tsx), [components/dashboard/workspace/RankedTrends.tsx](../../components/dashboard/workspace/RankedTrends.tsx), [components/dashboard/workspace/Sparkline.tsx](../../components/dashboard/workspace/Sparkline.tsx), [components/dashboard/workspace/TrendChart.tsx](../../components/dashboard/workspace/TrendChart.tsx), [components/dashboard/workspace/ViewParts.tsx](../../components/dashboard/workspace/ViewParts.tsx), [components/dashboard/workspace/WorkspaceDevices.tsx](../../components/dashboard/workspace/WorkspaceDevices.tsx).
- **Client/API paths** —.
- **Server actions in imported modules** `attachLocation`, `changeRun`, `completeDeviceTransfer`, `confirmDeviceTap`, `createDashboardPlan`, `createFirstDeviceLocation`, `deviceSetupDrafts`, `deviceSetupStatus`, `editFeedback`, `editWorkspaceDevice`, `findPackagedDevice`, `firstLocation`, `issueDeviceHandoff`, `markDeviceLinkWritten`, `markFeedbackReviewed`, `openIssue`, `placardAction`, `saveDevicePlacement`, `saveQuarter`, `stageDeviceTransfer`, `startDeviceTapTest`, `updateDashboardPlan`, `updateEvidencePlan`, `viewAddedDevice`.
- **Data collections** [accounts](../../supabase/migrations/005_accounts_multi_location.sql), [business_workspaces](../../supabase/migrations/027_business_workspace_foundation.sql), [issue_playbooks](../../supabase/migrations/034_tap_feedback.sql), [model_jobs](../../supabase/migrations/042_model_jobs.sql), [playbook_people](../../supabase/migrations/031_business_playbook.sql), [restaurants](../../supabase/migrations/000_base_schema.sql), [tap_device_setups](../../supabase/migrations/046_tap_device_setup.sql), [tap_feedback](../../supabase/migrations/034_tap_feedback.sql), [tap_placards](../../supabase/migrations/034_tap_feedback.sql), [tap_placements](../../supabase/migrations/043_feedback_placements.sql).
- **Database functions** [dashboard_device_estimates](../../supabase/migrations/058_feedback_device_estimates.sql), [dashboard_summary](../../supabase/migrations/056_historical_yelp_feedback.sql), [dashboard_theme_timelines](../../supabase/migrations/060_dashboard_theme_timelines.sql), [issue_transition](../../supabase/migrations/038_tap_evidence_playbooks.sql), [model_claim](../../supabase/migrations/042_model_jobs.sql), [model_finish](../../supabase/migrations/042_model_jobs.sql), [model_prepare](../../supabase/migrations/042_model_jobs.sql), [provision_replova_account_workspace](../../supabase/migrations/028_account_first_onboarding.sql), [tap_assign_device](../../supabase/migrations/043_feedback_placements.sql), [tap_attach_evidence](../../supabase/migrations/038_tap_evidence_playbooks.sql), [tap_create_issue](../../supabase/migrations/038_tap_evidence_playbooks.sql), [tap_device_confirm](../../supabase/migrations/050_dashboard_team_and_device_names.sql), [tap_device_lookup](../../supabase/migrations/046_tap_device_setup.sql), [tap_device_observe](../../supabase/migrations/046_tap_device_setup.sql), [tap_device_phone_test](../../supabase/migrations/048_device_phone_setup.sql), [tap_device_redeem](../../supabase/migrations/046_tap_device_setup.sql), [tap_device_save](../../supabase/migrations/046_tap_device_setup.sql), [tap_edit_device](../../supabase/migrations/047_dashboard_device_management.sql), [tap_first_location](../../supabase/migrations/034_tap_feedback.sql), [tap_flow_period](../../supabase/migrations/044_automatic_feedback_analysis.sql), [tap_issue_quarter](../../supabase/migrations/038_tap_evidence_playbooks.sql), [tap_placement_report](../../supabase/migrations/043_feedback_placements.sql), [tap_retry_analysis](../../supabase/migrations/049_feedback_analysis_coverage.sql), [tap_simulation_transition](../../supabase/migrations/038_tap_evidence_playbooks.sql), [tap_verify_issue](../../supabase/migrations/039_tap_feedback_trend.sql).
- **Model boundary** Shared model wrapper is reachable in this route import graph. See operation-specific scopes in the [AI audit](architecture.md).
- **Accessibility scan** No tagged axe violations in either captured default state.
- **Screens** [1440 px](workspace-devices-1440.jpg) · [390 px](workspace-devices-390.jpg).

## `/dashboard/dot`

Owner opens the placement manager in Dot mode. Copy customer URL, download QR, preview a test, move a placement, revoke a link and add a device. Uses the same manager as Tap.

Fully implemented shared manager. The screenshot shows an existing Tap while the header says Dot. The product is a creation default and should not be read as an inventory filter. Preserve revocation of outstanding encounters.

- **Entry** [app/dashboard/dot/page.tsx](../../app/dashboard/dot/page.tsx).
- **Rendered headings** Set up your Dot, Reception Tap, Add another device.
- **Controls in main content** Copy, Download printable QR, Preview and test form, Move device, Revoke this link, Dot Tap, Device name, Placement, Location time zone, Create device link, Rename a placement, View feedback, View test submissions.
- **Components in the route tree** [app/dashboard/CopyButton.tsx](../../app/dashboard/CopyButton.tsx), [app/dashboard/tap/PlacementManager.tsx](../../app/dashboard/tap/PlacementManager.tsx), [components/HeadingText.tsx](../../components/HeadingText.tsx).
- **Client/API paths** —.
- **Server actions in imported modules** `attachLocation`, `changeRun`, `createFirstDeviceLocation`, `editFeedback`, `firstLocation`, `openIssue`, `placardAction`, `saveQuarter`, `updateEvidencePlan`.
- **Data collections** [accounts](../../supabase/migrations/005_accounts_multi_location.sql), [business_workspaces](../../supabase/migrations/027_business_workspace_foundation.sql), [issue_playbooks](../../supabase/migrations/034_tap_feedback.sql), [restaurants](../../supabase/migrations/000_base_schema.sql), [tap_feedback](../../supabase/migrations/034_tap_feedback.sql), [tap_placards](../../supabase/migrations/034_tap_feedback.sql), [tap_placements](../../supabase/migrations/043_feedback_placements.sql).
- **Database functions** [issue_transition](../../supabase/migrations/038_tap_evidence_playbooks.sql), [provision_replova_account_workspace](../../supabase/migrations/028_account_first_onboarding.sql), [tap_assign_device](../../supabase/migrations/043_feedback_placements.sql), [tap_attach_evidence](../../supabase/migrations/038_tap_evidence_playbooks.sql), [tap_create_issue](../../supabase/migrations/038_tap_evidence_playbooks.sql), [tap_first_location](../../supabase/migrations/034_tap_feedback.sql), [tap_issue_quarter](../../supabase/migrations/038_tap_evidence_playbooks.sql), [tap_retry_analysis](../../supabase/migrations/049_feedback_analysis_coverage.sql), [tap_simulation_transition](../../supabase/migrations/038_tap_evidence_playbooks.sql), [tap_verify_issue](../../supabase/migrations/039_tap_feedback_trend.sql).
- **Model boundary** No model call in the page import graph. API-mediated generation, where available, is described above and in the [AI audit](architecture.md).
- **Accessibility scan** No tagged axe violations in either captured default state.
- **Screens** [1440 px](workspace-dot-1440.jpg) · [390 px](workspace-dot-390.jpg).

## `/dashboard/feedback`

Owner filters by site, date, device, rating, theme, mention and written status. Search, page, expand individual responses, mark reviewed and export scoped CSV. A query-selected legacy view also exposes correction, test mode, placement report and flow.

Fully implemented with parallel inbox surfaces. Keep exports scoped to the same customer data and distinguish review status from analysis status. On mobile the controls occupy much of the first screen before the first response.

- **Entry** [app/dashboard/feedback/page.tsx](../../app/dashboard/feedback/page.tsx).
- **Rendered headings** Feedback inbox, Customer feedback.
- **Controls in main content** Custom dates, Location, Date range, Device, Rating, Theme, Employee mentioned, ↓ Export CSV, Search comments or placements, Search feedback, Written only, All responses, To review, Reviewed, Sort feedback, Per page, Apply, Open response, Mark reviewed, Next page.
- **Components in the route tree** [app/dashboard/BookmarkLocation.tsx](../../app/dashboard/BookmarkLocation.tsx), [app/dashboard/PilotSetup.tsx](../../app/dashboard/PilotSetup.tsx), [app/dashboard/feedback/FeedbackContent.tsx](../../app/dashboard/feedback/FeedbackContent.tsx), [components/HeadingText.tsx](../../components/HeadingText.tsx), [components/brand/EditorialTitle.tsx](../../components/brand/EditorialTitle.tsx), [components/brand/ReplovaLoading.tsx](../../components/brand/ReplovaLoading.tsx), [components/dashboard/FeedbackFlow.tsx](../../components/dashboard/FeedbackFlow.tsx), [components/dashboard/PlacementReport.tsx](../../components/dashboard/PlacementReport.tsx), [components/dashboard/shell/DashboardNavigation.tsx](../../components/dashboard/shell/DashboardNavigation.tsx), [components/dashboard/workspace/CardLoading.tsx](../../components/dashboard/workspace/CardLoading.tsx), [components/dashboard/workspace/DashboardFilters.tsx](../../components/dashboard/workspace/DashboardFilters.tsx), [components/dashboard/workspace/FeedbackAccordion.tsx](../../components/dashboard/workspace/FeedbackAccordion.tsx), [components/dashboard/workspace/FilterMenus.tsx](../../components/dashboard/workspace/FilterMenus.tsx), [components/dashboard/workspace/FormButton.tsx](../../components/dashboard/workspace/FormButton.tsx), [components/dashboard/workspace/ViewParts.tsx](../../components/dashboard/workspace/ViewParts.tsx), [components/dashboard/workspace/WorkspaceFeedback.tsx](../../components/dashboard/workspace/WorkspaceFeedback.tsx).
- **Client/API paths** `/api/dashboard/feedback/export`.
- **Server actions in imported modules** `attachLocation`, `changeRun`, `createDashboardPlan`, `createFirstDeviceLocation`, `editFeedback`, `editWorkspaceDevice`, `firstLocation`, `markFeedbackReviewed`, `openIssue`, `placardAction`, `saveQuarter`, `updateDashboardPlan`, `updateEvidencePlan`.
- **Data collections** [accounts](../../supabase/migrations/005_accounts_multi_location.sql), [business_workspaces](../../supabase/migrations/027_business_workspace_foundation.sql), [issue_playbooks](../../supabase/migrations/034_tap_feedback.sql), [model_jobs](../../supabase/migrations/042_model_jobs.sql), [playbook_people](../../supabase/migrations/031_business_playbook.sql), [restaurants](../../supabase/migrations/000_base_schema.sql), [tap_analysis_locations](../../supabase/migrations/037_scoped_tap_analysis.sql), [tap_feedback](../../supabase/migrations/034_tap_feedback.sql), [tap_placards](../../supabase/migrations/034_tap_feedback.sql), [tap_placements](../../supabase/migrations/043_feedback_placements.sql), [team_directory_options](../../supabase/migrations/051_team_directory_options.sql).
- **Database functions** [dashboard_employee_reviews](../../supabase/migrations/050_dashboard_team_and_device_names.sql), [dashboard_summary](../../supabase/migrations/056_historical_yelp_feedback.sql), [dashboard_team_stats](../../supabase/migrations/050_dashboard_team_and_device_names.sql), [dashboard_theme_timelines](../../supabase/migrations/060_dashboard_theme_timelines.sql), [issue_transition](../../supabase/migrations/038_tap_evidence_playbooks.sql), [model_claim](../../supabase/migrations/042_model_jobs.sql), [model_finish](../../supabase/migrations/042_model_jobs.sql), [model_prepare](../../supabase/migrations/042_model_jobs.sql), [provision_replova_account_workspace](../../supabase/migrations/028_account_first_onboarding.sql), [tap_assign_device](../../supabase/migrations/043_feedback_placements.sql), [tap_attach_evidence](../../supabase/migrations/038_tap_evidence_playbooks.sql), [tap_create_issue](../../supabase/migrations/038_tap_evidence_playbooks.sql), [tap_edit_device](../../supabase/migrations/047_dashboard_device_management.sql), [tap_first_location](../../supabase/migrations/034_tap_feedback.sql), [tap_flow_period](../../supabase/migrations/044_automatic_feedback_analysis.sql), [tap_issue_quarter](../../supabase/migrations/038_tap_evidence_playbooks.sql), [tap_placement_report](../../supabase/migrations/043_feedback_placements.sql), [tap_retry_analysis](../../supabase/migrations/049_feedback_analysis_coverage.sql), [tap_simulation_transition](../../supabase/migrations/038_tap_evidence_playbooks.sql), [tap_verify_issue](../../supabase/migrations/039_tap_feedback_trend.sql).
- **Model boundary** Shared model wrapper is reachable in this route import graph. See operation-specific scopes in the [AI audit](architecture.md).
- **Accessibility scan** No tagged axe violations in either captured default state.
- **Screens** [1440 px](workspace-feedback-1440.jpg) · [390 px](workspace-feedback-390.jpg).

## `/dashboard/feedback-demo`

Signed-in user explores a synthetic sample business, supporting entries, analyses and tasks. Reset or refresh the sample and inspect changes in browser storage.

Fully implemented as a demonstration. Sample tasks and browser-local changes are UI-only relative to the live operation. It is easy to infer live progress from its plausible metrics. Preserve its sample label.

- **Entry** [app/dashboard/feedback-demo/page.tsx](../../app/dashboard/feedback-demo/page.tsx).
- **Rendered headings** Northline Auto Care, Customer feedback trend, Metric comparison, Top three recommended improvements, Progress and completion updates are often late or missing, Estimate details and added-work approvals are not consistently clear, Appointment and wait-time expectations do not always match shop capacity, Issues needing action, Sentiment mix, AI themes, Improvement tasks, New feedback.
- **Controls in main content** Reset demo, Refresh AI analysis, View 11 supporting entries, Create task, View 9 supporting entries, View 7 supporting entries, 2/5 Marisol Vega The repair itself seems fine, but I went most of the afternoon without an upda, 2/5 Inez Calderon The final total was about two hundred dollars above the first number. I appro, 2/5 Darnell Brooks I was told someone would call after the diagnosis. The call never came, and , 2/5 Amina Rahal I had an 8:30 appointment but the car did not enter a bay until after 9:20. I w, 1/5 Minerva Grant The air was cold for two days and then stopped again. I am waiting for a retu, 1/5 Cyrus Bennett A second bearing was added after I approved the first estimate. I understand , 2/5 Leona Fischer The mechanical work was good, but there was dark grease on the steering wheel, 1/5 Mateo Salazar I arranged a ride based on a noon pickup. No one contacted me when the part w, 2/5 Elena Kovacs Everyone was polite, but the promised update window passed by three hours. I n, 2/5 Hana Okafor The service advisor described the total as all-in, but the invoice included a s, 2/5 Elias Boone The original squeal is quieter but still present. I sent a video and have not r, 2/5 Maya Sato There is still a small spot under the car after the gasket repair. I understand l, 2/5 Malik Thompson Online booking showed a morning opening, but the desk said they were already, 2/5 Anika Shah I noticed oily fingerprints on the hood and a shop rag in the trunk. The leak is, 2/5 Amara Dupont I was told after-hours pickup was available, but the lockbox instructions arri, 2/5 Rafael Ibarra I approved diagnostic time in the morning and did not receive the findings un.
- **Components in the route tree** [app/dashboard/feedback-demo/FeedbackDemoClient.tsx](../../app/dashboard/feedback-demo/FeedbackDemoClient.tsx), [components/HeadingText.tsx](../../components/HeadingText.tsx), [components/dashboard/metrics/DashboardMetrics.tsx](../../components/dashboard/metrics/DashboardMetrics.tsx), [components/dashboard/metrics/FeedbackTrendChart.tsx](../../components/dashboard/metrics/FeedbackTrendChart.tsx).
- **Client/API paths** `/api/feedback-demo/analyze`.
- **Server actions in imported modules** —.
- **Data collections** [accounts](../../supabase/migrations/005_accounts_multi_location.sql), [business_workspaces](../../supabase/migrations/027_business_workspace_foundation.sql).
- **Database functions** [provision_replova_account_workspace](../../supabase/migrations/028_account_first_onboarding.sql).
- **Model boundary** No model call in the page import graph. API-mediated generation, where available, is described above and in the [AI audit](architecture.md).
- **Accessibility scan** 1440 px — aria-prohibited-attr (11). 390 px — aria-prohibited-attr (11).
- **Screens** [1440 px](workspace-feedback-demo-1440.jpg) · [390 px](workspace-feedback-demo-390.jpg).

## `/dashboard/playbook`

Workspace owner searches, creates, edits, versions or archives procedures, edits people and roles, requests improvement proposals, approves or rejects them, applies changes and manages follow-up tasks. Review and task views are query states.

Fully implemented versioned procedure library. The singular path and page title closely resemble the operational plans page. Browser evidence includes an active procedure and empty review and task queues. An assigned employee is a directory record rather than a login permission.

- **Entry** [app/dashboard/playbook/page.tsx](../../app/dashboard/playbook/page.tsx).
- **Rendered headings** Business Playbook, Customer handoff.
- **Controls in main content** Try sample playbook, People & roles, Find improvements, Owner-controlled changes, Search procedures, SERVICE DELIVERY 1, Customer handoff, New procedure, Edit, More procedure actions.
- **Components in the route tree** [app/dashboard/playbook/PlaybookClient.tsx](../../app/dashboard/playbook/PlaybookClient.tsx), [components/HeadingText.tsx](../../components/HeadingText.tsx).
- **Client/API paths** `/api/playbook`, `/api/playbook/demo/suggest`, `/api/playbook/suggest`.
- **Server actions in imported modules** —.
- **Data collections** [accounts](../../supabase/migrations/005_accounts_multi_location.sql), [business_workspaces](../../supabase/migrations/027_business_workspace_foundation.sql).
- **Database functions** [provision_replova_account_workspace](../../supabase/migrations/028_account_first_onboarding.sql).
- **Model boundary** No model call in the page import graph. API-mediated generation, where available, is described above and in the [AI audit](architecture.md).
- **Accessibility scan** No tagged axe violations in either captured default state.
- **Screens** [1440 px](workspace-playbook-1440.jpg) · [390 px](workspace-playbook-390.jpg).

## `/dashboard/playbook/demo`

Signed-in prospect or owner can try a prefilled procedure library, people, improvement proposals, version history, task changes and reset. Sample state persists in browser storage.

Fully implemented as a demo. Edits here are UI-only for live operations. The real and sample pages share an editor and can look almost identical on a small screen.

- **Entry** [app/dashboard/playbook/demo/page.tsx](../../app/dashboard/playbook/demo/page.tsx).
- **Rendered headings** Business Playbook, Repair status updates.
- **Controls in main content** Reset demo, People & roles, Find improvements, Synthetic demo · saved in this browser, Search procedures, CUSTOMER COMMUNICATION 1, Repair status updates, QUALITY CONTROL 1, Vehicle pickup quality check DRAFT, BILLING & ESTIMATES 1, Estimate and added-work approval, New procedure, Edit, More procedure actions.
- **Components in the route tree** [app/dashboard/playbook/PlaybookClient.tsx](../../app/dashboard/playbook/PlaybookClient.tsx), [components/HeadingText.tsx](../../components/HeadingText.tsx).
- **Client/API paths** `/api/playbook`, `/api/playbook/demo/suggest`, `/api/playbook/suggest`.
- **Server actions in imported modules** —.
- **Data collections** [accounts](../../supabase/migrations/005_accounts_multi_location.sql), [business_workspaces](../../supabase/migrations/027_business_workspace_foundation.sql).
- **Database functions** [provision_replova_account_workspace](../../supabase/migrations/028_account_first_onboarding.sql).
- **Model boundary** No model call in the page import graph. API-mediated generation, where available, is described above and in the [AI audit](architecture.md).
- **Accessibility scan** 1440 px — color-contrast (1).
- **Screens** [1440 px](workspace-playbook-demo-1440.jpg) · [390 px](workspace-playbook-demo-390.jpg).

## `/dashboard/playbooks`

Owner chooses a plan or suggested theme, starts an evidence-backed corrective plan, edits its owner, due date, concern target, checklist and step notes. The detail area links to evidence and later measurements. Workflow history is a separate query view.

Fully implemented dashboard planning. A saved plan, an AI suggestion and a confirmed external booking have different consequences. On mobile the library is stacked above detail. It can take several screens to see the effect of a selection.

- **Entry** [app/dashboard/playbooks/page.tsx](../../app/dashboard/playbooks/page.tsx).
- **Rendered headings** Business playbooks, Playbook library, Wait times, Wait times concerns, Action checklist, Measure the outcome.
- **Controls in main content** Custom dates, Location, Date range, Playbook status, Wait times Market Street · 0 of 4 steps, Address wait times 19 concerns, Address quality 11 concerns, Address customer support 10 concerns, Address communication 8 concerns, Edit, 44 of 176 responses mentioned this theme →, 1 Review the supporting responses Open, 2 Choose and assign an action Open, 3 Check how the change is working Open, 4 Review the outcome Open.
- **Components in the route tree** [app/dashboard/PilotSetup.tsx](../../app/dashboard/PilotSetup.tsx), [components/HeadingText.tsx](../../components/HeadingText.tsx), [components/brand/EditorialTitle.tsx](../../components/brand/EditorialTitle.tsx), [components/brand/ReplovaLoading.tsx](../../components/brand/ReplovaLoading.tsx), [components/dashboard/shell/DashboardNavigation.tsx](../../components/dashboard/shell/DashboardNavigation.tsx), [components/dashboard/workspace/CardLoading.tsx](../../components/dashboard/workspace/CardLoading.tsx), [components/dashboard/workspace/DashboardFilters.tsx](../../components/dashboard/workspace/DashboardFilters.tsx), [components/dashboard/workspace/FilterMenus.tsx](../../components/dashboard/workspace/FilterMenus.tsx), [components/dashboard/workspace/FormButton.tsx](../../components/dashboard/workspace/FormButton.tsx), [components/dashboard/workspace/PlaybookAssignee.tsx](../../components/dashboard/workspace/PlaybookAssignee.tsx), [components/dashboard/workspace/PlaybookStepNotes.tsx](../../components/dashboard/workspace/PlaybookStepNotes.tsx), [components/dashboard/workspace/ViewParts.tsx](../../components/dashboard/workspace/ViewParts.tsx), [components/dashboard/workspace/WorkspacePlaybooks.tsx](../../components/dashboard/workspace/WorkspacePlaybooks.tsx).
- **Client/API paths** —.
- **Server actions in imported modules** `attachLocation`, `changeRun`, `createDashboardPlan`, `createFirstDeviceLocation`, `editFeedback`, `editWorkspaceDevice`, `firstLocation`, `markFeedbackReviewed`, `openIssue`, `placardAction`, `saveQuarter`, `updateDashboardPlan`, `updateEvidencePlan`.
- **Data collections** [accounts](../../supabase/migrations/005_accounts_multi_location.sql), [business_workspaces](../../supabase/migrations/027_business_workspace_foundation.sql), [issue_playbooks](../../supabase/migrations/034_tap_feedback.sql), [model_jobs](../../supabase/migrations/042_model_jobs.sql), [playbook_people](../../supabase/migrations/031_business_playbook.sql), [restaurants](../../supabase/migrations/000_base_schema.sql), [tap_feedback](../../supabase/migrations/034_tap_feedback.sql), [tap_placards](../../supabase/migrations/034_tap_feedback.sql), [tap_placements](../../supabase/migrations/043_feedback_placements.sql), [team_directory_options](../../supabase/migrations/051_team_directory_options.sql).
- **Database functions** [dashboard_employee_reviews](../../supabase/migrations/050_dashboard_team_and_device_names.sql), [dashboard_summary](../../supabase/migrations/056_historical_yelp_feedback.sql), [dashboard_team_stats](../../supabase/migrations/050_dashboard_team_and_device_names.sql), [dashboard_theme_timelines](../../supabase/migrations/060_dashboard_theme_timelines.sql), [issue_transition](../../supabase/migrations/038_tap_evidence_playbooks.sql), [model_claim](../../supabase/migrations/042_model_jobs.sql), [model_finish](../../supabase/migrations/042_model_jobs.sql), [model_prepare](../../supabase/migrations/042_model_jobs.sql), [provision_replova_account_workspace](../../supabase/migrations/028_account_first_onboarding.sql), [tap_assign_device](../../supabase/migrations/043_feedback_placements.sql), [tap_attach_evidence](../../supabase/migrations/038_tap_evidence_playbooks.sql), [tap_create_issue](../../supabase/migrations/038_tap_evidence_playbooks.sql), [tap_edit_device](../../supabase/migrations/047_dashboard_device_management.sql), [tap_first_location](../../supabase/migrations/034_tap_feedback.sql), [tap_flow_period](../../supabase/migrations/044_automatic_feedback_analysis.sql), [tap_issue_quarter](../../supabase/migrations/038_tap_evidence_playbooks.sql), [tap_placement_report](../../supabase/migrations/043_feedback_placements.sql), [tap_retry_analysis](../../supabase/migrations/049_feedback_analysis_coverage.sql), [tap_simulation_transition](../../supabase/migrations/038_tap_evidence_playbooks.sql), [tap_verify_issue](../../supabase/migrations/039_tap_feedback_trend.sql).
- **Model boundary** Shared model wrapper is reachable in this route import graph. See operation-specific scopes in the [AI audit](architecture.md).
- **Accessibility scan** No tagged axe violations in either captured default state.
- **Screens** [1440 px](workspace-playbooks-1440.jpg) · [390 px](workspace-playbooks-390.jpg).

## `/dashboard/playbooks/[id]`

Authorized location owner opens an issue or quarterly plan, reviews evidence, documents the incident and chooses its path. Applicable states expose constraints, provider and quote comparisons, appointment confirmation, change requests, corrective tasks, owner verification and activity.

Partial as a universal workflow. Evidence plans can simulate service, staff and safety use internal tasks, and only eligible older service runs can use a verified live gateway. Screen evidence shows the incident stage. Later stages depend on the stored run type, version and receipts.

- **Entry** [app/dashboard/playbooks/[id]/page.tsx](../../app/dashboard/playbooks/%5Bid%5D/page.tsx).
- **Rendered headings** Wait times, Action record, Customer feedback, Price comparison.
- **Controls in main content** View details · Feedback comparison, View supporting evidence, 1Log what happenedCurrent step, What happened and where?, Find an outside provider Internal corrective task, Save incident, 2Find and compare providersView details, 3Get and confirm quotesView details, 4Schedule serviceView details, 5Verify the fixView details, View details and provider activity ↗, All Playbooks, Provider integrations.
- **Components in the route tree** [app/dashboard/BookmarkLocation.tsx](../../app/dashboard/BookmarkLocation.tsx), [app/dashboard/playbooks/RunRefresh.tsx](../../app/dashboard/playbooks/RunRefresh.tsx), [app/dashboard/playbooks/[id]/EvidencePlan.tsx](../../app/dashboard/playbooks/%5Bid%5D/EvidencePlan.tsx), [app/dashboard/playbooks/[id]/FeedbackTrend.tsx](../../app/dashboard/playbooks/%5Bid%5D/FeedbackTrend.tsx), [components/HeadingText.tsx](../../components/HeadingText.tsx), [components/dashboard/workspace/ActivityPanel.tsx](../../components/dashboard/workspace/ActivityPanel.tsx).
- **Client/API paths** —.
- **Server actions in imported modules** `attachLocation`, `changeRun`, `createFirstDeviceLocation`, `editFeedback`, `firstLocation`, `openIssue`, `placardAction`, `saveQuarter`, `updateEvidencePlan`.
- **Data collections** [accounts](../../supabase/migrations/005_accounts_multi_location.sql), [business_workspaces](../../supabase/migrations/027_business_workspace_foundation.sql), [issue_activity](../../supabase/migrations/034_tap_feedback.sql), [issue_playbooks](../../supabase/migrations/034_tap_feedback.sql), [playbook_tasks](../../supabase/migrations/031_business_playbook.sql), [restaurants](../../supabase/migrations/000_base_schema.sql), [tap_feedback](../../supabase/migrations/034_tap_feedback.sql), [tap_placards](../../supabase/migrations/034_tap_feedback.sql), [tap_placements](../../supabase/migrations/043_feedback_placements.sql).
- **Database functions** [issue_transition](../../supabase/migrations/038_tap_evidence_playbooks.sql), [provision_replova_account_workspace](../../supabase/migrations/028_account_first_onboarding.sql), [tap_assign_device](../../supabase/migrations/043_feedback_placements.sql), [tap_attach_evidence](../../supabase/migrations/038_tap_evidence_playbooks.sql), [tap_create_issue](../../supabase/migrations/038_tap_evidence_playbooks.sql), [tap_feedback_trend](../../supabase/migrations/039_tap_feedback_trend.sql), [tap_first_location](../../supabase/migrations/034_tap_feedback.sql), [tap_flow_period](../../supabase/migrations/044_automatic_feedback_analysis.sql), [tap_issue_followup](../../supabase/migrations/038_tap_evidence_playbooks.sql), [tap_issue_quarter](../../supabase/migrations/038_tap_evidence_playbooks.sql), [tap_placement_report](../../supabase/migrations/043_feedback_placements.sql), [tap_retry_analysis](../../supabase/migrations/049_feedback_analysis_coverage.sql), [tap_simulation_transition](../../supabase/migrations/038_tap_evidence_playbooks.sql), [tap_verify_issue](../../supabase/migrations/039_tap_feedback_trend.sql).
- **Model boundary** No model call in the page import graph. API-mediated generation, where available, is described above and in the [AI audit](architecture.md).
- **Accessibility scan** No tagged axe violations in either captured default state.
- **Screens** [1440 px](workspace-playbooks-id-1440.jpg) · [390 px](workspace-playbooks-id-390.jpg).

## `/dashboard/review-requests`

The route layout redirects to the command center. The retained page implements CSV upload, pending/sent/opened/clicked metrics, send-all and request history. Authenticated APIs and a public tracking route remain.

Backend-only from the current dashboard. Playwright followed the redirect at both widths. Do not count an active campaign UI or infer that direct API sends are paused. Reconcile the canonical feature brief before any restoration.

- **Entry** [app/dashboard/review-requests/page.tsx](../../app/dashboard/review-requests/page.tsx).
- **Rendered headings** Command center, Customer experience, Ratings over time, What changed in customer feedback, Communication, Quality, What customers mention, Where to focus next, Review wait times with the team.
- **Controls in main content** Custom dates, Location, Date range, View evidence →, Hide graph, 4–5 stars, 3 stars, 1–2 stars, Read related feedback →, Quality, Customer support, Wait times, Communication, It took a while before someone could help me. →, Read supporting comments →.
- **Components in the route tree** [components/HeadingText.tsx](../../components/HeadingText.tsx), [components/icons.tsx](../../components/icons.tsx).
- **Client/API paths** `/api/restaurant`, `/api/review-requests/list`, `/api/review-requests/send`, `/api/review-requests/stats`, `/api/review-requests/upload`.
- **Server actions in imported modules** —.
- **Data collections** —.
- **Database functions** —.
- **Model boundary** No model call in the page import graph. API-mediated generation, where available, is described above and in the [AI audit](architecture.md).
- **Accessibility scan** No tagged axe violations in either captured default state.
- **Screens** [1440 px](workspace-review-requests-1440.jpg) · [390 px](workspace-review-requests-390.jpg).

## `/dashboard/reviews`

Connected business owner manages public Google reviews. View score, rating, volume and awaiting replies, filter reviews, choose a draft, copy or post it and mark it replied. Urgent, success, disconnected, empty demo and inactive states depend on location and plan.

Fully implemented core inbox and provider handoff in source. The fixture rendered sample review cards alongside live zero-valued statistics. Visually differentiate the two and verify advanced metrics and filters against the feature brief. Real publication requires Google authorization.

- **Entry** [app/dashboard/reviews/page.tsx](../../app/dashboard/reviews/page.tsx).
- **Rendered headings** Market Street, Customer feedback and replies, Queue health.
- **Controls in main content** Open settings, Connect now, Needs Reply 2, Completed 0, All 4, ★★★★★ 2/5 Marcus T. Urgent DEMO The repair was done well, but I waited almost forty minutes pas, Professional, Warm, Brief, Copy, Reply on Google, ★★★★★ 3/5 Priya K. DEMO The brake service was thorough and the advisor was helpful, but the est, ★★★★★ 5/5 Elena V. DEMO Maya was wonderful during my first visit. She walked me through every o, ★★★★★ 4/5 Danielle B. DEMO Really happy with the tire replacement and the technician was excell.
- **Components in the route tree** [app/dashboard/AutoDismissBanner.tsx](../../app/dashboard/AutoDismissBanner.tsx), [app/dashboard/CopyButton.tsx](../../app/dashboard/CopyButton.tsx), [app/dashboard/DemoMode.tsx](../../app/dashboard/DemoMode.tsx), [app/dashboard/PostReplyButton.tsx](../../app/dashboard/PostReplyButton.tsx), [app/dashboard/ReviewList.tsx](../../app/dashboard/ReviewList.tsx), [app/dashboard/WorkspaceEmptyState.tsx](../../app/dashboard/WorkspaceEmptyState.tsx), [components/HeadingText.tsx](../../components/HeadingText.tsx), [components/dashboard/StatTile.tsx](../../components/dashboard/StatTile.tsx), [components/icons.tsx](../../components/icons.tsx).
- **Client/API paths** `/api/post-reply`, `/api/reviews/mark-replied`.
- **Server actions in imported modules** —.
- **Data collections** [accounts](../../supabase/migrations/005_accounts_multi_location.sql), [business_workspaces](../../supabase/migrations/027_business_workspace_foundation.sql), [reputation_scores](../../supabase/migrations/001_core_schema.sql), [restaurants](../../supabase/migrations/000_base_schema.sql), [reviews](../../supabase/migrations/000_base_schema.sql).
- **Database functions** [provision_replova_account_workspace](../../supabase/migrations/028_account_first_onboarding.sql).
- **Model boundary** No model call in the page import graph. API-mediated generation, where available, is described above and in the [AI audit](architecture.md).
- **Accessibility scan** No tagged axe violations in either captured default state.
- **Screens** [1440 px](workspace-reviews-1440.jpg) · [390 px](workspace-reviews-390.jpg).

## `/dashboard/settings`

Account owner manages email, password, deletion, workspace and location names, automatic feedback analysis and Google reply automation. Integrations and provider links are conditional. Account, Workspace & locations, Feedback, Reply automation and Integrations are client-selected panels.

Partially implemented relative to the brief. The current controls surface auto-reply and delay. Sync now, low-rating threshold, Agency reply persona and report logo lack corresponding inputs here. A hidden Integrations category can make the review-center connection CTA hard to complete.

- **Entry** [app/dashboard/settings/page.tsx](../../app/dashboard/settings/page.tsx).
- **Rendered headings** Settings, Account.
- **Controls in main content** Account, Workspace & locations, Feedback, Reply automation, Sign out, Change email address, Change password, Delete account.
- **Components in the route tree** [app/dashboard/settings/ChangeOwnerEmail.tsx](../../app/dashboard/settings/ChangeOwnerEmail.tsx), [app/dashboard/settings/SettingsControls.tsx](../../app/dashboard/settings/SettingsControls.tsx), [components/HeadingText.tsx](../../components/HeadingText.tsx), [components/auth/AccountForm.tsx](../../components/auth/AccountForm.tsx), [components/auth/PasswordFields.tsx](../../components/auth/PasswordFields.tsx), [components/brand/ReplovaLoading.tsx](../../components/brand/ReplovaLoading.tsx), [components/brand/ReplovaLogo.tsx](../../components/brand/ReplovaLogo.tsx), [components/icons.tsx](../../components/icons.tsx), [components/settings/GoogleBusinessWorkspaceSettings.tsx](../../components/settings/GoogleBusinessWorkspaceSettings.tsx).
- **Client/API paths** `/api/account/delete`, `/api/auth/email-change`, `/api/auth/google`, `/api/auth/google/disconnect`, `/api/auth/google/locations`, `/api/auth/google/set-location`, `/api/auth/google/status`, `/api/auth/magic-link`, `/api/auth/password/login`, `/api/auth/password/recover`, `/api/auth/password/resend`, `/api/auth/password/update`, `/api/auth/session`, `/api/auth/signup`, `/api/settings`.
- **Server actions in imported modules** `attachLocation`, `changeRun`, `createFirstDeviceLocation`, `editFeedback`, `firstLocation`, `openIssue`, `placardAction`, `renameLocation`, `renameWorkspace`, `saveQuarter`, `setFeedbackAnalysis`, `updateEvidencePlan`.
- **Data collections** [accounts](../../supabase/migrations/005_accounts_multi_location.sql), [business_workspaces](../../supabase/migrations/027_business_workspace_foundation.sql), [issue_playbooks](../../supabase/migrations/034_tap_feedback.sql), [restaurant_settings](../../supabase/migrations/001_core_schema.sql), [restaurants](../../supabase/migrations/000_base_schema.sql), [tap_analysis_locations](../../supabase/migrations/037_scoped_tap_analysis.sql), [tap_feedback](../../supabase/migrations/034_tap_feedback.sql), [tap_placards](../../supabase/migrations/034_tap_feedback.sql), [tap_placements](../../supabase/migrations/043_feedback_placements.sql).
- **Database functions** [issue_transition](../../supabase/migrations/038_tap_evidence_playbooks.sql), [provision_replova_account_workspace](../../supabase/migrations/028_account_first_onboarding.sql), [tap_assign_device](../../supabase/migrations/043_feedback_placements.sql), [tap_attach_evidence](../../supabase/migrations/038_tap_evidence_playbooks.sql), [tap_create_issue](../../supabase/migrations/038_tap_evidence_playbooks.sql), [tap_first_location](../../supabase/migrations/034_tap_feedback.sql), [tap_issue_quarter](../../supabase/migrations/038_tap_evidence_playbooks.sql), [tap_retry_analysis](../../supabase/migrations/049_feedback_analysis_coverage.sql), [tap_simulation_transition](../../supabase/migrations/038_tap_evidence_playbooks.sql), [tap_verify_issue](../../supabase/migrations/039_tap_feedback_trend.sql).
- **Model boundary** No model call in the page import graph. API-mediated generation, where available, is described above and in the [AI audit](architecture.md).
- **Accessibility scan** No tagged axe violations in either captured default state.
- **Screens** [1440 px](workspace-settings-1440.jpg) · [390 px](workspace-settings-390.jpg).

## `/dashboard/settings/providers`

Owner checks research availability, gateway credential presence, live enablement and selected pilot location. Links to plans. Deployment administrators configure the channel out of band.

Fully implemented read-only status. There is no self-service provider credential or permission editor. A configured flag does not prove end-to-end availability. Do not display credential values.

- **Entry** [app/dashboard/settings/providers/page.tsx](../../app/dashboard/settings/providers/page.tsx).
- **Rendered headings** Provider integrations, Local research, Quotes and booking.
- **Controls in main content** Open Playbooks.
- **Components in the route tree** [components/HeadingText.tsx](../../components/HeadingText.tsx).
- **Client/API paths** —.
- **Server actions in imported modules** —.
- **Data collections** [accounts](../../supabase/migrations/005_accounts_multi_location.sql), [business_workspaces](../../supabase/migrations/027_business_workspace_foundation.sql), [restaurants](../../supabase/migrations/000_base_schema.sql).
- **Database functions** [provision_replova_account_workspace](../../supabase/migrations/028_account_first_onboarding.sql).
- **Model boundary** No model call in the page import graph. API-mediated generation, where available, is described above and in the [AI audit](architecture.md).
- **Accessibility scan** No tagged axe violations in either captured default state.
- **Screens** [1440 px](workspace-settings-providers-1440.jpg) · [390 px](workspace-settings-providers-390.jpg).

## `/dashboard/tap`

Owner creates a Tap or Dot link, chooses placement and time zone, downloads a QR, copies the URL, runs a test, moves a device or revokes access. Can set up its first location or attach an eligible legacy site.

Fully implemented issuance and revocation. A physical scan or NFC write requires hardware. The product-specific page and Live devices overlap. Phone credentials, test visits and durable customer URLs require visibly distinct treatment.

- **Entry** [app/dashboard/tap/page.tsx](../../app/dashboard/tap/page.tsx).
- **Rendered headings** Set up your Tap, Reception Tap, Add another device.
- **Controls in main content** Copy, Download printable QR, Preview and test form, Move device, Revoke this link, Dot Tap, Device name, Placement, Location time zone, Create device link, Rename a placement, View feedback, View test submissions.
- **Components in the route tree** [app/dashboard/CopyButton.tsx](../../app/dashboard/CopyButton.tsx), [app/dashboard/tap/PlacementManager.tsx](../../app/dashboard/tap/PlacementManager.tsx), [components/HeadingText.tsx](../../components/HeadingText.tsx).
- **Client/API paths** —.
- **Server actions in imported modules** `attachLocation`, `changeRun`, `createFirstDeviceLocation`, `editFeedback`, `firstLocation`, `openIssue`, `placardAction`, `saveQuarter`, `updateEvidencePlan`.
- **Data collections** [accounts](../../supabase/migrations/005_accounts_multi_location.sql), [business_workspaces](../../supabase/migrations/027_business_workspace_foundation.sql), [issue_playbooks](../../supabase/migrations/034_tap_feedback.sql), [restaurants](../../supabase/migrations/000_base_schema.sql), [tap_feedback](../../supabase/migrations/034_tap_feedback.sql), [tap_placards](../../supabase/migrations/034_tap_feedback.sql), [tap_placements](../../supabase/migrations/043_feedback_placements.sql).
- **Database functions** [issue_transition](../../supabase/migrations/038_tap_evidence_playbooks.sql), [provision_replova_account_workspace](../../supabase/migrations/028_account_first_onboarding.sql), [tap_assign_device](../../supabase/migrations/043_feedback_placements.sql), [tap_attach_evidence](../../supabase/migrations/038_tap_evidence_playbooks.sql), [tap_create_issue](../../supabase/migrations/038_tap_evidence_playbooks.sql), [tap_first_location](../../supabase/migrations/034_tap_feedback.sql), [tap_issue_quarter](../../supabase/migrations/038_tap_evidence_playbooks.sql), [tap_retry_analysis](../../supabase/migrations/049_feedback_analysis_coverage.sql), [tap_simulation_transition](../../supabase/migrations/038_tap_evidence_playbooks.sql), [tap_verify_issue](../../supabase/migrations/039_tap_feedback_trend.sql).
- **Model boundary** No model call in the page import graph. API-mediated generation, where available, is described above and in the [AI audit](architecture.md).
- **Accessibility scan** No tagged axe violations in either captured default state.
- **Screens** [1440 px](workspace-tap-1440.jpg) · [390 px](workspace-tap-390.jpg).

## `/dashboard/team`

Owner manages people, titles, departments and hierarchy, edits owner contact data, searches the roster, inspects customer mentions and follows links to private feedback. Optional AI helps interpret profiles and hierarchy.

Fully implemented directory. Mentions measure matching text, not employee performance. Scope differs between workspace-wide team records and location feedback. The secondary people editor in the procedure library can conceal that the same records back both.

- **Entry** [app/dashboard/team/page.tsx](../../app/dashboard/team/page.tsx).
- **Rendered headings** Team, Employee directory, Workspace owner, Customer mentions.
- **Controls in main content** + Add team member, Manage departments and job titles, Search employees, Department, Customer mentions, Workspace owner, Edit Workspace owner, View private feedback (0).
- **Components in the route tree** [app/dashboard/team/TeamEditor.tsx](../../app/dashboard/team/TeamEditor.tsx), [app/dashboard/team/TeamOptions.tsx](../../app/dashboard/team/TeamOptions.tsx), [components/brand/ReplovaLoading.tsx](../../components/brand/ReplovaLoading.tsx), [components/dashboard/shell/DashboardNavigation.tsx](../../components/dashboard/shell/DashboardNavigation.tsx), [components/dashboard/workspace/CardLoading.tsx](../../components/dashboard/workspace/CardLoading.tsx), [components/dashboard/workspace/DashboardFilters.tsx](../../components/dashboard/workspace/DashboardFilters.tsx), [components/dashboard/workspace/DeviceBusy.tsx](../../components/dashboard/workspace/DeviceBusy.tsx), [components/dashboard/workspace/FilterMenus.tsx](../../components/dashboard/workspace/FilterMenus.tsx), [components/dashboard/workspace/ViewParts.tsx](../../components/dashboard/workspace/ViewParts.tsx).
- **Client/API paths** —.
- **Server actions in imported modules** `deleteEmployee`, `manageTeamOption`, `rankTeamTitles`, `saveEmployee`, `saveManualTitleOrder`, `suggestTeamProfile`.
- **Data collections** [accounts](../../supabase/migrations/005_accounts_multi_location.sql), [business_workspaces](../../supabase/migrations/027_business_workspace_foundation.sql), [model_jobs](../../supabase/migrations/042_model_jobs.sql), [playbook_people](../../supabase/migrations/031_business_playbook.sql), [restaurants](../../supabase/migrations/000_base_schema.sql), [tap_feedback](../../supabase/migrations/034_tap_feedback.sql), [tap_placards](../../supabase/migrations/034_tap_feedback.sql), [team_directory_options](../../supabase/migrations/051_team_directory_options.sql).
- **Database functions** [dashboard_employee_reviews](../../supabase/migrations/050_dashboard_team_and_device_names.sql), [dashboard_summary](../../supabase/migrations/056_historical_yelp_feedback.sql), [dashboard_team_stats](../../supabase/migrations/050_dashboard_team_and_device_names.sql), [dashboard_theme_timelines](../../supabase/migrations/060_dashboard_theme_timelines.sql), [manage_team_directory_option](../../supabase/migrations/051_team_directory_options.sql), [model_claim](../../supabase/migrations/042_model_jobs.sql), [model_finish](../../supabase/migrations/042_model_jobs.sql), [model_prepare](../../supabase/migrations/042_model_jobs.sql), [provision_replova_account_workspace](../../supabase/migrations/028_account_first_onboarding.sql), [save_team_member_contacts](../../supabase/migrations/052_team_owner_and_contact.sql), [save_team_title_hierarchy](../../supabase/migrations/053_team_title_hierarchy.sql), [tap_flow_period](../../supabase/migrations/044_automatic_feedback_analysis.sql), [tap_placement_report](../../supabase/migrations/043_feedback_placements.sql).
- **Model boundary** Shared model wrapper is reachable in this route import graph. See operation-specific scopes in the [AI audit](architecture.md).
- **Accessibility scan** No tagged axe violations in either captured default state.
- **Screens** [1440 px](workspace-team-1440.jpg) · [390 px](workspace-team-390.jpg).

## `/dashboard/themes`

Owner compares concern and praise counts, explores ranked topics, timeline and shares, inspects matching evidence and opens or starts a corrective plan.

Fully implemented aggregation. Exact source, range, denominator and distinct submissions matter. On phone the evidence follows the entire topic list. Without written/analysis coverage the issue share can be misread.

- **Entry** [app/dashboard/themes/page.tsx](../../app/dashboard/themes/page.tsx).
- **Rendered headings** Recurring issues, Theme trends, Concern breakdown, Wait times, Supporting feedback, Related playbook.
- **Controls in main content** Custom dates, Location, Date range, Hide graph, Communication, Customer support, Quality, Wait times, View share of responses, Concerns (19), Praise (25), “It took a while before someone could help me.” Dec 4 · Reception Tap · Market Street · 2 stars, “It took a while before someone could help me.” Dec 3 · Reception Tap · Market Street · 2 stars, “It took a while before someone could help me.” Dec 2 · Reception Tap · Market Street · 2 stars, View all 19 responses →, Open playbook.
- **Components in the route tree** [components/brand/EditorialTitle.tsx](../../components/brand/EditorialTitle.tsx), [components/brand/ReplovaLoading.tsx](../../components/brand/ReplovaLoading.tsx), [components/dashboard/shell/DashboardNavigation.tsx](../../components/dashboard/shell/DashboardNavigation.tsx), [components/dashboard/workspace/CardLoading.tsx](../../components/dashboard/workspace/CardLoading.tsx), [components/dashboard/workspace/Charts.tsx](../../components/dashboard/workspace/Charts.tsx), [components/dashboard/workspace/DashboardFilters.tsx](../../components/dashboard/workspace/DashboardFilters.tsx), [components/dashboard/workspace/DeviceChartPoints.tsx](../../components/dashboard/workspace/DeviceChartPoints.tsx), [components/dashboard/workspace/FilterMenus.tsx](../../components/dashboard/workspace/FilterMenus.tsx), [components/dashboard/workspace/RankedTrends.tsx](../../components/dashboard/workspace/RankedTrends.tsx), [components/dashboard/workspace/Sparkline.tsx](../../components/dashboard/workspace/Sparkline.tsx), [components/dashboard/workspace/ThemeTimeline.tsx](../../components/dashboard/workspace/ThemeTimeline.tsx), [components/dashboard/workspace/TrendChart.tsx](../../components/dashboard/workspace/TrendChart.tsx), [components/dashboard/workspace/ViewParts.tsx](../../components/dashboard/workspace/ViewParts.tsx), [components/dashboard/workspace/WorkspaceThemes.tsx](../../components/dashboard/workspace/WorkspaceThemes.tsx).
- **Client/API paths** —.
- **Server actions in imported modules** —.
- **Data collections** [accounts](../../supabase/migrations/005_accounts_multi_location.sql), [business_workspaces](../../supabase/migrations/027_business_workspace_foundation.sql), [issue_playbooks](../../supabase/migrations/034_tap_feedback.sql), [restaurants](../../supabase/migrations/000_base_schema.sql), [tap_feedback](../../supabase/migrations/034_tap_feedback.sql), [tap_placards](../../supabase/migrations/034_tap_feedback.sql).
- **Database functions** [dashboard_summary](../../supabase/migrations/056_historical_yelp_feedback.sql), [dashboard_theme_timelines](../../supabase/migrations/060_dashboard_theme_timelines.sql), [provision_replova_account_workspace](../../supabase/migrations/028_account_first_onboarding.sql), [tap_flow_period](../../supabase/migrations/044_automatic_feedback_analysis.sql), [tap_placement_report](../../supabase/migrations/043_feedback_placements.sql).
- **Model boundary** No model call in the page import graph. API-mediated generation, where available, is described above and in the [AI audit](architecture.md).
- **Accessibility scan** No tagged axe violations in either captured default state.
- **Screens** [1440 px](workspace-themes-1440.jpg) · [390 px](workspace-themes-390.jpg).

## `/dashboard/youtube`

Channel owner opens cached channel metrics, videos, playlists and reply workload. Refreshes channel, follows external channel links and drills into detail. The YouTube layout has its own tabs.

Fully implemented connected-channel catalog in source. The fixture showed stale authorization and cached data simultaneously. Zero drafts and missing metrics have different meanings. Requires owner-scoped connection, with Google Business authorization handled separately.

- **Entry** [app/dashboard/youtube/page.tsx](../../app/dashboard/youtube/page.tsx).
- **Rendered headings** Channel overview, Move from a video to its conversations, Customer handoff walkthrough, Playlists, All videos, Operations guides.
- **Controls in main content** Overview, All Videos, Playlists, Reply Queue, YouTube Settings, Refresh channel, View on YouTube, Review drafts, View all videos, Thumbnail unavailable Customer handoff walkthrough Date unavailable, 0 Needs review, 0 Approved, 0 Published, 0 Failed, View all playlists, All videos 1 indexed upload, including videos with no synced comments., Thumbnail unavailable Operations guides 0 owned videos in playlist order.
- **Components in the route tree** [components/HeadingText.tsx](../../components/HeadingText.tsx), [components/icons.tsx](../../components/icons.tsx), [components/youtube/YouTubeStudioClient.tsx](../../components/youtube/YouTubeStudioClient.tsx).
- **Client/API paths** `/api/youtube/studio`.
- **Server actions in imported modules** —.
- **Data collections** —.
- **Database functions** —.
- **Model boundary** No model call in the page import graph. API-mediated generation, where available, is described above and in the [AI audit](architecture.md).
- **Accessibility scan** No tagged axe violations in either captured default state.
- **Screens** [1440 px](workspace-youtube-1440.jpg) · [390 px](workspace-youtube-390.jpg).

## `/dashboard/youtube/automation`

Channel owner can turn drafting off, pause automation, edit eligibility policy, review disclosures and manage publishing consent. The settings API accepts both drafting states. The mounted page only sends false. The dedicated knowledge editor has no import in a dashboard route.

Partially implemented. Consent and automatic sync/draft processing exist. Public auto-publishing is deliberately disabled. A saved policy is not a running publisher. Manual public posting has its own explicit approval path.

- **Entry** [app/dashboard/youtube/automation/page.tsx](../../app/dashboard/youtube/automation/page.tsx).
- **Rendered headings** YouTube automation, Auto-publishing.
- **Controls in main content** Overview, All Videos, Playlists, Reply Queue, YouTube Settings, Disable automatic drafting, Pause automation, Manual Approval Drafts wait in the Reply Queue for you to review and publish., Auto-Publish Configure eligibility now. The worker remains disabled until a later release., Review and authorize, Auto-Publish, Manual Review, Skip, Daily reply limit Maximum eligible public replies per day., Minimum confidence % Lower-confidence classifications go to Manual Review., Advanced safeguards Reply timing, commenter cooldown, and video eligibility, Save publishing rules.
- **Components in the route tree** [components/HeadingText.tsx](../../components/HeadingText.tsx), [components/YouTubeAutoPublishingSettings.tsx](../../components/YouTubeAutoPublishingSettings.tsx), [components/icons.tsx](../../components/icons.tsx).
- **Client/API paths** `/api/youtube/automation/consent`, `/api/youtube/automation/pause`, `/api/youtube/automation/policy`, `/api/youtube/automation/settings`.
- **Server actions in imported modules** —.
- **Data collections** —.
- **Database functions** —.
- **Model boundary** No model call in the page import graph. API-mediated generation, where available, is described above and in the [AI audit](architecture.md).
- **Accessibility scan** No tagged axe violations in either captured default state.
- **Screens** [1440 px](workspace-youtube-automation-1440.jpg) · [390 px](workspace-youtube-automation-390.jpg).

## `/dashboard/youtube/playlists`

Channel owner browses cached playlists and an all-videos collection, refreshes the catalog and opens matching playlist details.

Fully implemented catalog. The fixture includes an empty owned playlist. Uploads and playlist membership have different cardinalities. Tab overflow and repeated connection notices consume space on a phone.

- **Entry** [app/dashboard/youtube/playlists/page.tsx](../../app/dashboard/youtube/playlists/page.tsx).
- **Rendered headings** Playlists, All videos, Operations guides.
- **Controls in main content** Overview, All Videos, Playlists, Reply Queue, YouTube Settings, Refresh channel, View on YouTube, All videos 1 indexed upload, including videos with no synced comments., Thumbnail unavailable Operations guides 0 owned videos in playlist order.
- **Components in the route tree** [components/HeadingText.tsx](../../components/HeadingText.tsx), [components/icons.tsx](../../components/icons.tsx), [components/youtube/YouTubeStudioClient.tsx](../../components/youtube/YouTubeStudioClient.tsx).
- **Client/API paths** `/api/youtube/studio`.
- **Server actions in imported modules** —.
- **Data collections** —.
- **Database functions** —.
- **Model boundary** No model call in the page import graph. API-mediated generation, where available, is described above and in the [AI audit](architecture.md).
- **Accessibility scan** No tagged axe violations in either captured default state.
- **Screens** [1440 px](workspace-youtube-playlists-1440.jpg) · [390 px](workspace-youtube-playlists-390.jpg).

## `/dashboard/youtube/playlists/[playlistId]`

Channel owner selects an owned playlist, searches indexed titles or comments and opens a video within that playlist. Cached membership preserves order and excludes external-channel content.

Fully implemented scoped detail. The fixture rendered zero owned members. An empty list, an unknown ID and a stale connection are distinct states. Show the connection notice without hiding the search result.

- **Entry** [app/dashboard/youtube/playlists/[playlistId]/page.tsx](../../app/dashboard/youtube/playlists/%5BplaylistId%5D/page.tsx).
- **Rendered headings** Operations guides.
- **Controls in main content** Overview, All Videos, Playlists, Reply Queue, YouTube Settings, Refresh channel, View on YouTube, Search video titles and indexed comments.
- **Components in the route tree** [components/HeadingText.tsx](../../components/HeadingText.tsx), [components/icons.tsx](../../components/icons.tsx), [components/youtube/YouTubeStudioClient.tsx](../../components/youtube/YouTubeStudioClient.tsx).
- **Client/API paths** `/api/youtube/studio`.
- **Server actions in imported modules** —.
- **Data collections** —.
- **Database functions** —.
- **Model boundary** No model call in the page import graph. API-mediated generation, where available, is described above and in the [AI audit](architecture.md).
- **Accessibility scan** No tagged axe violations in either captured default state.
- **Screens** [1440 px](workspace-youtube-playlists-playlistId-1440.jpg) · [390 px](workspace-youtube-playlists-playlistId-390.jpg).

## `/dashboard/youtube/replies`

Channel owner filters the draft queue by review, approval, published, skipped and failed states. Inspect evidence, edit or approve, skip and explicitly publish an eligible draft or address a failure.

Fully implemented for manual publishing. The render showed an empty review queue. Source links status and approval to a separate publish transition. A paid draft receipt, approval and provider-confirmed publication should remain distinct.

- **Entry** [app/dashboard/youtube/replies/page.tsx](../../app/dashboard/youtube/replies/page.tsx).
- **Rendered headings** Reply queue.
- **Controls in main content** Overview, All Videos, Playlists, Reply Queue, YouTube Settings, YouTube settings, Needs Review, Approved, Published, Skipped, Failed, Go to Settings.
- **Components in the route tree** [components/HeadingText.tsx](../../components/HeadingText.tsx), [components/icons.tsx](../../components/icons.tsx), [components/youtube/YouTubeReplyQueue.tsx](../../components/youtube/YouTubeReplyQueue.tsx).
- **Client/API paths** `/api/youtube/reply-queue`, `/api/youtube/reply-queue/`.
- **Server actions in imported modules** —.
- **Data collections** —.
- **Database functions** —.
- **Model boundary** No model call in the page import graph. API-mediated generation, where available, is described above and in the [AI audit](architecture.md).
- **Accessibility scan** No tagged axe violations in either captured default state.
- **Screens** [1440 px](workspace-youtube-replies-1440.jpg) · [390 px](workspace-youtube-replies-390.jpg).

## `/dashboard/youtube/videos`

Channel owner searches owned uploads and indexed comments, views comment workload by video, refreshes and opens a video.

Fully implemented catalog. A fixture video rendered with a thumbnail fallback. Retain catalog entries even when they have zero synced comments. Unknown dates or channel totals should stay distinguishable from zero.

- **Entry** [app/dashboard/youtube/videos/page.tsx](../../app/dashboard/youtube/videos/page.tsx).
- **Rendered headings** All videos, Customer handoff walkthrough.
- **Controls in main content** Overview, All Videos, Playlists, Reply Queue, YouTube Settings, Refresh channel, View on YouTube, Search video titles and indexed comments, Thumbnail unavailable Customer handoff walkthrough Date unavailable, 0 Needs review, 0 Approved, 0 Published, 0 Failed.
- **Components in the route tree** [components/HeadingText.tsx](../../components/HeadingText.tsx), [components/icons.tsx](../../components/icons.tsx), [components/youtube/YouTubeStudioClient.tsx](../../components/youtube/YouTubeStudioClient.tsx).
- **Client/API paths** `/api/youtube/studio`.
- **Server actions in imported modules** —.
- **Data collections** —.
- **Database functions** —.
- **Model boundary** No model call in the page import graph. API-mediated generation, where available, is described above and in the [AI audit](architecture.md).
- **Accessibility scan** No tagged axe violations in either captured default state.
- **Screens** [1440 px](workspace-youtube-videos-1440.jpg) · [390 px](workspace-youtube-videos-390.jpg).

## `/dashboard/youtube/videos/[videoId]`

Channel owner opens video metadata, external video URL, comment and draft status filters and associated reply workflow. Return to all videos via the breadcrumb.

Fully implemented detail and queue linkage. The fixture reached the named video with empty draft tabs. The content surface repeats queue controls. Keep channel and video predicates in all reads and writes.

- **Entry** [app/dashboard/youtube/videos/[videoId]/page.tsx](../../app/dashboard/youtube/videos/%5BvideoId%5D/page.tsx).
- **Rendered headings** Customer handoff walkthrough.
- **Controls in main content** Overview, All Videos, Playlists, Reply Queue, YouTube Settings, All videos, Open video, Needs Review, Approved, Published, Skipped, Failed, Back to videos.
- **Components in the route tree** [components/HeadingText.tsx](../../components/HeadingText.tsx), [components/icons.tsx](../../components/icons.tsx), [components/youtube/YouTubeReplyQueue.tsx](../../components/youtube/YouTubeReplyQueue.tsx).
- **Client/API paths** `/api/youtube/reply-queue`, `/api/youtube/reply-queue/`.
- **Server actions in imported modules** —.
- **Data collections** —.
- **Database functions** —.
- **Model boundary** No model call in the page import graph. API-mediated generation, where available, is described above and in the [AI audit](architecture.md).
- **Accessibility scan** No tagged axe violations in either captured default state.
- **Screens** [1440 px](workspace-youtube-videos-videoId-1440.jpg) · [390 px](workspace-youtube-videos-videoId-390.jpg).
