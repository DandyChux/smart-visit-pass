# SMART Visit Pass

A patient-facing and care-team pre-visit review demo built with Svelte 5,
Vite, and the SMART on FHIR JavaScript client.

> **Synthetic data only.** This is an educational demonstration, not a
> clinical decision-support system. Do not use it with real patient data.

## Submission links

Replace these placeholders before submitting:

- **Deployed application:** <REPLACE BEFORE SUBMISSION>
- **Source repository:** <REPLACE BEFORE SUBMISSION>
- **YouTube demonstration:** <REPLACE BEFORE SUBMISSION>

The README is included in the source repository. The deployed application
and recording should demonstrate the same version of the code.

## Launch instructions for reviewers

### Recommended: SMART Health IT EHR launch

1. Open the [SMART Health IT Launcher](https://launch.smarthealthit.org/).
2. Choose **FHIR Version: R4** and **Provider EHR Launch**.
3. In **Client Registration & Validation**, choose **Public**, **Loose**
   validation, and **PKCE Auto** for this sandbox demonstration.
    - The app is a browser-based public client; it must not use a client
      secret.
    - Loose validation accepts the app's public client ID, requested scopes,
      and redirect URI without strict registration.
4. In **App's Launch URL**, enter:
   `https://<your-deployed-host>/launch.html`
5. Select a synthetic patient if prompted, then click **Launch** and
   authorize the requested access.
6. The launcher returns to `/index.html`. A successful launch displays the
   patient context, granted scopes if reported by the server, and the
   medication, allergy, condition, and observation cards.
7. Select **Generate QR visit pass** to demonstrate optional requirement 6.
   Scan the code or select **Open recipient view**.

For local testing, use the Vite URL instead, typically
`http://localhost:5173/launch.html`. Use the exact URL printed by Vite if
its port differs.

### Standalone launch

To start a standalone launch directly from `/launch.html`, configure
`VITE_SMART_ISSUER` with the R4 SMART Health IT **simulator issuer** for
your selected sandbox configuration. It may contain a path like
`/v/r4/sim/.../fhir`.

Do not use `https://launch.smarthealthit.org` as the issuer; that is the
launcher website, not a FHIR issuer. The generic
`https://launch.smarthealthit.org/v/r4/fhir` endpoint may also be
insufficient for standalone testing because the launcher uses simulator
settings to provide launch options. Prefer the issuer supplied by the
launcher, if present, or the exact simulator issuer configured for the
test.

## Local setup

1. Install dependencies:

    ```sh
    bun install
    ```

2. Copy `.env.example` to `.env.local`.
3. Set `VITE_SMART_CLIENT_ID` to the public client ID used by the launcher.
   With the launcher's **Loose** validation, a value such as
   `smart-visit-pass-local` can be used for testing.
4. For direct standalone launch, set `VITE_SMART_ISSUER` to the
   simulator-specific R4 issuer. EHR launch receives its issuer from the
   launch context and does not need this setting.
5. Start the development server:

    ```sh
    bun run dev
    ```

6. Open the Vite URL printed in the terminal and use `/launch.html`.

Vite environment variables are build-time configuration and are available
to browser code. Never put a client secret, access token, or other private
credential in a `VITE_` variable. Restart the development server after
changing `.env.local`. Set production environment variables in the hosting
provider and rebuild/redeploy the app.

## Requirement 1: Working app and clear purpose

SMART Visit Pass is a pre-visit check-in view for patients and care teams.
It brings together medication requests, allergies/intolerances, active
conditions, and a limited set of recent vital-sign observations returned
for the patient in SMART launch context.

The app highlights repeated medication names as **possible duplicates**.
This is a conservative exact-name comparison, not a determination that
therapy is duplicated or unsafe. The app does not have clinically validated
high-risk-medication rules.

The app provides a review summary beyond the unchanged starter project; it
does not diagnose, recommend treatment, or replace patient or clinician
review.

## Requirement 2: FHIR data retrieval and use

After SMART authorization, the app reads the patient from launch context
with `client.patient.read()`. It uses that patient's ID in the patient-scoped
resource searches:

| Resource             | Request                               | How the app uses it                                                                          |
| -------------------- | ------------------------------------- | -------------------------------------------------------------------------------------------- |
| `Patient`            | `client.patient.read()`               | Shows patient name and date of birth; supplies patient context for the searches.             |
| `MedicationRequest`  | `patient={id}&status=active`          | Shows medication name, request status, and dosage instructions when present.                 |
| `AllergyIntolerance` | `patient={id}`                        | Shows the coded allergy/intolerance name, clinical status, and criticality when present.     |
| `Condition`          | `patient={id}&clinical-status=active` | Shows coded active conditions and their clinical status.                                     |
| `Observation`        | `patient={id}&category=vital-signs`   | Shows a limited set of recent vital-sign observations and their values/dates when available. |

The medication, allergy, condition, and observation requests are scoped to
the patient ID from SMART context. The list requests are limited; the app
does not present them as a complete medical history. Only records with
displayable values are shown.

Each list request is handled independently. A request that succeeds with no
displayable entries is shown separately from a failed request. An empty
allergy result does not mean “No Known Allergies,” and a failed request means
the information is unavailable—not that the patient has none.

## Requirement 3: SMART workflow and settings

The browser app uses the `fhirclient` library for SMART authorization and
authorized FHIR requests.

- **Launch type:** `src/launch.ts` distinguishes EHR launch from standalone
  launch. For EHR launch, the incoming URL includes `launch`; for standalone
  launch, the app uses a configured or launcher-provided FHIR issuer and
  requests patient launch context.
- **FHIR server base URL (`iss`):** EHR launch receives the issuer from the
  launcher/EHR. Standalone launch needs the correct sandbox issuer, which
  may be a simulator-specific `/sim/.../fhir` URL.
- **Client ID:** `VITE_SMART_CLIENT_ID` identifies the public app to the
  sandbox. It is not a client secret or access token.
- **Scopes:** `launch` requests EHR launch context; `launch/patient`
  requests patient context for standalone launch. `openid` and `fhirUser`
  request identity claims. The `patient/<Resource>.read` scopes request
  read access to the named patient resource types.
- **Redirect URI:** authorization returns to `/index.html` on the same
  host. `src/launch.ts` constructs the redirect URI from the current origin.
  In strict validation, it must exactly match the registered redirect URI.
- **Starting authorization:** `src/launch.ts` calls `authorize()` with the
  public client ID, scopes, and redirect URI. For EHR launch, it relies on
  the EHR-provided launch context rather than setting a standalone issuer.
- **Completing authorization:** after redirect, `src/lib/fhir.ts` calls
  `ready()` to complete the authorization-code/access-token workflow and
  obtain the client used for FHIR requests.
- **SMART configuration and requests:** the SMART client library handles
  the authorization flow and uses the authorized client for FHIR requests.
  The UI displays granted scopes when they are available in the token
  response.

This is a browser-based public client. Do not add a client secret to
frontend code or environment variables beginning with `VITE_`.

## Requirement 4: Accurate and understandable information

The UI distinguishes records returned, no records returned, and unavailable
requests. It does not present missing allergy data as “No Known Allergies.”
Missing medication or condition entries are not represented as proof that
the patient has no therapy or condition.

The app displays a limited snapshot of sandbox FHIR data. It does not verify
that the source records are complete, current, or clinically correct.

## Requirement 5: Responsible development

- The app is intended for synthetic sandbox data only.
- No client secret is included in browser code.
- The app is not a substitute for patient confirmation or clinician review.
- Duplicate matching is exact-name only. It does not detect generic/brand
  equivalence or determine clinical risk.
- The visit pass is not encrypted, access-controlled, revocable, or expiring.
- This project does not claim conformance to the official International
  Patient Summary (IPS) implementation guide.

## Requirement 6: Kill the Clipboard

The optional **Make a visit pass** control creates a JSON snapshot and QR
code locally in the browser. The QR opens `pass.html`, which displays the
snapshot for the recipient.

The payload is encoded in the URL fragment. The fragment is not sent in the
HTTP request for the recipient page, but it is readable by anyone who gets
the link and may remain in browser history. Base64 encoding is not
encryption. Do not generate or share this pass with real patient data.
