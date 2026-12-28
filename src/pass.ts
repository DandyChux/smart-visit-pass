const container = document.querySelector<HTMLElement>("#pass");

function showMessage(title: string, message: string) {
	if (!container) return;

	const heading = document.createElement("h1");
	heading.textContent = title;

	const paragraph = document.createElement("p");
	paragraph.textContent = message;

	container.replaceChildren(heading, paragraph);
}

function decodeBase64Url(value: string): string {
	const base64 = value
		.replaceAll("-", "+")
		.replaceAll("_", "/")
		.padEnd(Math.ceil(value.length / 4) * 4, "=");

	const binary = atob(base64);
	const bytes = Uint8Array.from(binary, (character) =>
		character.charCodeAt(0),
	);

	return new TextDecoder().decode(bytes);
}

if (!container) {
	throw new Error("Visit pass container was not found.");
}

try {
	const encoded = window.location.hash.slice(1);

	if (!encoded) {
		showMessage(
			"No visit pass found",
			"The QR link does not contain a visit-pass snapshot.",
		);
	} else {
		const pass = JSON.parse(decodeBase64Url(encoded)) as unknown;

		const heading = document.createElement("h1");
		heading.textContent = "Visit pass snapshot";

		const data = document.createElement("pre");
		data.textContent = JSON.stringify(pass, null, 2);

		container.replaceChildren(heading, data);
	}
} catch {
	showMessage(
		"Could not read this visit pass",
		"The link is incomplete or the snapshot is not valid JSON.",
	);
}
