import { authorize } from "fhirclient/browser";

const EHR_SCOPES = [
	"launch",
	"openid",
	"fhirUser",
	"patient/Patient.read",
	"patient/MedicationRequest.read",
	"patient/AllergyIntolerance.read",
	"patient/Condition.read",
	"patient/Observation.read",
].join(" ");

const STANDALONE_SCOPES = [
	"launch/patient",
	"openid",
	"fhirUser",
	"patient/Patient.read",
	"patient/MedicationRequest.read",
	"patient/AllergyIntolerance.read",
	"patient/Condition.read",
	"patient/Observation.read",
].join(" ");

function showError(message: string) {
	const status = document.querySelector<HTMLElement>("#launch-status");
	if (status) status.textContent = message;
}

async function startLaunch() {
	const clientId = import.meta.env.VITE_SMART_CLIENT_ID?.trim();

	if (!clientId) {
		showError(
			"Missing VITE_SMART_CLIENT_ID. Configure the public client ID and rebuild.",
		);
		return;
	}

	const params = new URLSearchParams(window.location.search);
	const isEhrLaunch = params.has("launch");
	const redirectUri = `${window.location.origin}/index.html`;

	if (isEhrLaunch) {
		if (!params.get("iss")) {
			showError(
				"This EHR launch did not include an issuer (iss) parameter.",
			);
			return;
		}

		try {
			await authorize({
				clientId,
				scope: EHR_SCOPES,
				redirectUri,
			});
		} catch (error) {
			showError(
				error instanceof Error
					? error.message
					: "Could not start EHR authorization.",
			);
		}

		return;
	}

	const issuer =
		params.get("aud")?.trim() ||
		params.get("iss")?.trim() ||
		import.meta.env.VITE_SMART_ISSUER?.trim();

	if (!issuer) {
		showError(
			"Standalone launch needs VITE_SMART_ISSUER. Set it to your sandbox FHIR issuer.",
		);
		return;
	}

	try {
		await authorize({
			clientId,
			iss: issuer,
			scope: STANDALONE_SCOPES,
			redirectUri,
		});
	} catch (error) {
		showError(
			error instanceof Error
				? error.message
				: "Could not start standalone authorization.",
		);
	}
}

void startLaunch();
