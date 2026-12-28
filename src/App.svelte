<script lang="ts">
	import { onMount } from "svelte";
	import QRCode from "qrcode";
	import {
		loadVisitSummary,
		type FieldStatus,
		type VisitSummary,
	} from "./lib/fhir";

	let pageState = $state<"loading" | "ready" | "error" | "unlaunched">(
		"loading",
	);
	let summary = $state<VisitSummary | null>(null);
	let errorMessage = $state("");
	let qrDataUrl = $state("");
	let shareUrl = $state("");
	let sharing = $state(false);
	let shareError = $state("");

	onMount(async () => {
		const params = new URLSearchParams(window.location.search);
		const oauthError = params.get("error");

		if (oauthError) {
			pageState = "error";
			errorMessage = params.get("error_description") ?? oauthError;
			return;
		}

		if (!params.has("code")) {
			pageState = "unlaunched";
			return;
		}

		try {
			summary = await loadVisitSummary();
			pageState = "ready";
		} catch (error) {
			pageState = "error";
			errorMessage =
				error instanceof Error
					? error.message
					: "SMART authorization or patient data loading failed.";
		}
	});

	function statusLabel<T>(field: FieldStatus<T>) {
		if (field.status === "ok") return `${field.data.length} returned`;
		if (field.status === "empty") return "No records returned";
		return "Unavailable";
	}

	function hasPossibleDuplicate(
		medicationName: string,
		currentIndex: number,
	) {
		if (summary?.medications.status !== "ok") return false;

		const normalized = medicationName.trim().toLowerCase();
		return summary.medications.data.some(
			(item, index) =>
				index !== currentIndex &&
				item.name.trim().toLowerCase() === normalized,
		);
	}

	function fieldForPass<T>(field: FieldStatus<T>) {
		if (field.status === "ok") {
			return { status: field.status, records: field.data };
		}
		return { status: field.status, note: field.reason };
	}

	function encodeBase64Url(value: string) {
		const bytes = new TextEncoder().encode(value);
		let binary = "";
		for (const byte of bytes) binary += String.fromCharCode(byte);

		return btoa(binary)
			.replaceAll("+", "-")
			.replaceAll("/", "_")
			.replace(/=+$/, "");
	}

	async function createVisitPass() {
		if (!summary) return;

		sharing = true;
		shareError = "";
		qrDataUrl = "";
		shareUrl = "";

		try {
			const pass = {
				title: "SMART Visit Pass — synthetic-data demonstration",
				createdAt: new Date().toISOString(),
				patient: {
					name: summary.patientName,
					birthDate: summary.birthDate ?? null,
				},
				medications: fieldForPass(summary.medications),
				allergies: fieldForPass(summary.allergies),
				conditions: fieldForPass(summary.conditions),
				vitals: fieldForPass(summary.vitals),
				note: "Informational snapshot only. Verify all details with the patient and care team; this is not medical advice or a complete clinical record.",
			};

			const url = new URL("/pass.html", window.location.origin);
			url.hash = encodeBase64Url(JSON.stringify(pass));

			const qr = await QRCode.toDataURL(url.toString(), {
				errorCorrectionLevel: "M",
				margin: 2,
				width: 320,
			});

			shareUrl = url.toString();
			qrDataUrl = qr;
		} catch (error) {
			shareError =
				error instanceof Error
					? error.message
					: "The local sharing pass could not be generated.";
		} finally {
			sharing = false;
		}
	}
</script>

<svelte:head>
	<title>SMART Visit Pass | Pre-visit check-in</title>
	<meta
		name="description"
		content="A synthetic-data SMART on FHIR pre-visit medication, allergy, condition, and vitals review."
	/>
</svelte:head>

<main class="shell">
	<header class="topbar">
		<a class="wordmark" href="/" aria-label="SMART Visit Pass home">
			<span class="brand-mark" aria-hidden="true">+</span>
			<span>SMART<span class="wordmark-light">Pass</span></span>
		</a>
		<span class="environment">
			<span class="environment-dot"></span>
			Synthetic sandbox demo
		</span>
	</header>

	<section class="intro" aria-labelledby="page-title">
		<p class="eyebrow">
			PRE-VISIT CHECK-IN <span>·</span> PATIENT + CARE TEAM
		</p>
		<h1 id="page-title">A clearer start<br />to every visit.</h1>
		<p class="intro-copy">
			Review the medication, allergy, and condition information returned
			for this patient. Missing records stay marked as unknown—not as
			proof that nothing exists.
		</p>
	</section>

	{#if pageState === "loading"}
		<section class="notice" role="status" aria-live="polite">
			<span class="spinner" aria-hidden="true"></span>
			<div>
				<strong>Completing SMART launch</strong>
				<p>Waiting for authorization and the patient’s FHIR data.</p>
			</div>
		</section>
	{:else if pageState === "unlaunched"}
		<section class="notice notice-action">
			<div>
				<strong>Start with a SMART launch</strong>
				<p>
					Open the registered launch URL to connect to the configured
					synthetic-data sandbox.
				</p>
			</div>
			<a class="button-link" href="/launch.html">
				Start standalone launch <span aria-hidden="true">↗</span>
			</a>
		</section>
	{:else if pageState === "error"}
		<section class="notice notice-error" role="alert">
			<div>
				<strong>Could not load the patient context</strong>
				<p>{errorMessage}</p>
				<a href="/launch.html">Try the SMART launch again</a>
			</div>
		</section>
	{:else if summary}
		<section class="patient-card" aria-label="Patient summary">
			<div>
				<p class="eyebrow">PATIENT IN CONTEXT</p>
				<h2>{summary.patientName}</h2>
				<p class="patient-meta">
					{summary.birthDate
						? `Date of birth: ${summary.birthDate}`
						: "Date of birth not recorded"}
				</p>
			</div>
			<div class="scope-block">
				<span class="scope-label">Granted scopes</span>
				<p>
					{summary.grantedScopes.length
						? summary.grantedScopes.join(" · ")
						: "The server did not report granted scopes."}
				</p>
			</div>
		</section>

		<div class="section-heading">
			<div>
				<p class="eyebrow">REVIEW THE RECORD</p>
				<h2>What we found</h2>
			</div>
			<p class="section-note">
				FHIR records are a snapshot, not a complete medical history.
			</p>
		</div>

		<section class="record-grid" aria-label="FHIR record summary">
			<article class="record-card">
				<div class="card-heading">
					<span class="card-index">01</span>
					<div>
						<h3>Medications</h3>
						<span class="card-status">
							{statusLabel(summary.medications)}
						</span>
					</div>
				</div>
				{#if summary.medications.status === "ok"}
					<ul class="record-list">
						{#each summary.medications.data as medication, index (`${medication.name}-${index}`)}
							<li>
								<div>
									<strong>{medication.name}</strong>
									<span>
										{medication.status}{medication.instructions
											? ` · ${medication.instructions}`
											: ""}
									</span>
								</div>
								{#if hasPossibleDuplicate(medication.name, index)}
									<span class="flag">Possible duplicate</span>
								{/if}
							</li>
						{/each}
					</ul>
				{:else}
					<p class="empty-copy">{summary.medications.reason}</p>
				{/if}
				<p class="card-footnote">
					Name matches are prompts for review, not proof of duplicate
					therapy. No high-risk medication rules are configured.
				</p>
			</article>

			<article class="record-card">
				<div class="card-heading">
					<span class="card-index">02</span>
					<div>
						<h3>Allergies &amp; intolerances</h3>
						<span class="card-status">
							{statusLabel(summary.allergies)}
						</span>
					</div>
				</div>
				{#if summary.allergies.status === "ok"}
					<ul class="record-list">
						{#each summary.allergies.data as allergy, index (`${allergy.name}-${index}`)}
							<li>
								<div>
									<strong>{allergy.name}</strong>
									<span>
										{allergy.clinicalStatus}{allergy.criticality
											? ` · ${allergy.criticality} criticality`
											: ""}
									</span>
								</div>
							</li>
						{/each}
					</ul>
				{:else}
					<p class="empty-copy">{summary.allergies.reason}</p>
				{/if}
				<p class="card-footnote">
					No returned allergy record does not mean “No Known
					Allergies.” Confirm directly with the patient.
				</p>
			</article>

			<article class="record-card">
				<div class="card-heading">
					<span class="card-index">03</span>
					<div>
						<h3>Conditions</h3>
						<span class="card-status">
							{statusLabel(summary.conditions)}
						</span>
					</div>
				</div>
				{#if summary.conditions.status === "ok"}
					<ul class="record-list">
						{#each summary.conditions.data as condition, index (`${condition.name}-${index}`)}
							<li>
								<div>
									<strong>{condition.name}</strong>
									<span>{condition.clinicalStatus}</span>
								</div>
							</li>
						{/each}
					</ul>
				{:else}
					<p class="empty-copy">{summary.conditions.reason}</p>
				{/if}
				<p class="card-footnote">
					A missing condition entry is not evidence that the patient
					has no condition.
				</p>
			</article>

			<article class="record-card">
				<div class="card-heading">
					<span class="card-index">04</span>
					<div>
						<h3>Recent observations</h3>
						<span class="card-status">
							{statusLabel(summary.vitals)}
						</span>
					</div>
				</div>
				{#if summary.vitals.status === "ok"}
					<ul class="record-list">
						{#each summary.vitals.data as vital, index (`${vital.name}-${index}`)}
							<li>
								<div>
									<strong>{vital.name}</strong>
									<span>
										{vital.value}{vital.date
											? ` · ${vital.date}`
											: ""}
									</span>
								</div>
							</li>
						{/each}
					</ul>
				{:else}
					<p class="empty-copy">{summary.vitals.reason}</p>
				{/if}
				<p class="card-footnote">
					Only a limited set of recent vital-sign observations is
					requested.
				</p>
			</article>
		</section>

		<section class="sharing" aria-labelledby="sharing-title">
			<div class="sharing-copy">
				<p class="eyebrow">OPTIONAL · KILL THE CLIPBOARD</p>
				<h2 id="sharing-title">Make a visit pass</h2>
				<p>
					Create a local JSON summary and QR link for this synthetic
					demo. The link keeps the payload in its URL fragment so the
					data is not sent in the HTTP request, but it is still
					readable by anyone who gets the link.
				</p>
				<button
					class="button-primary"
					type="button"
					onclick={createVisitPass}
					disabled={sharing}
				>
					{sharing
						? "Creating pass…"
						: qrDataUrl
							? "Regenerate visit pass"
							: "Generate QR visit pass"}
				</button>
				<p class="privacy-warning">
					Demo only: do not generate or share this pass with real
					patient data. It is not encrypted, access-controlled, or
					expiring.
				</p>
				{#if shareError}
					<p class="error-copy" role="alert">{shareError}</p>
				{/if}
			</div>

			{#if qrDataUrl}
				<div class="qr-result">
					<img
						src={qrDataUrl}
						alt="QR code that opens this visit pass"
					/>
					<a href={shareUrl} target="_blank" rel="noreferrer">
						Open recipient view <span aria-hidden="true">↗</span>
					</a>
				</div>
			{/if}
		</section>
	{/if}

	<footer class="footer">
		<p>
			SMART Visit Pass <span>·</span> Synthetic-data educational project
		</p>
		<p>
			Not for clinical decisions. Confirm information with the patient and
			care team.
		</p>
	</footer>
</main>

<style>
	:global(*) {
		box-sizing: border-box;
	}
	:global(body) {
		margin: 0;
		background: #f1f4f2;
		color: #1c2e31;
		font-family:
			Inter,
			ui-sans-serif,
			system-ui,
			-apple-system,
			BlinkMacSystemFont,
			"Segoe UI",
			sans-serif;
	}
	:global(button),
	:global(a) {
		font: inherit;
	}
	:global(a:focus-visible),
	:global(button:focus-visible) {
		outline: 3px solid #d97845;
		outline-offset: 3px;
	}
	.shell {
		width: min(1120px, 100% - 48px);
		margin: 0 auto;
	}
	.topbar {
		height: 76px;
		display: flex;
		align-items: center;
		justify-content: space-between;
		border-bottom: 1px solid #d5ded9;
	}
	.wordmark {
		display: inline-flex;
		align-items: center;
		gap: 10px;
		color: #18383b;
		font-size: 17px;
		font-weight: 760;
		letter-spacing: -0.04em;
		text-decoration: none;
	}
	.wordmark-light {
		font-weight: 430;
	}
	.brand-mark {
		display: grid;
		width: 28px;
		height: 28px;
		place-items: center;
		border-radius: 8px 8px 8px 2px;
		background: #1c5857;
		color: #f5f5ed;
		font-size: 22px;
		line-height: 1;
	}
	.environment {
		display: inline-flex;
		align-items: center;
		gap: 8px;
		color: #58706d;
		font:
			600 11px/1.2 ui-monospace,
			SFMono-Regular,
			Menlo,
			monospace;
		letter-spacing: 0.04em;
		text-transform: uppercase;
	}
	.environment-dot {
		width: 7px;
		height: 7px;
		border-radius: 50%;
		background: #b86b43;
		box-shadow: 0 0 0 3px #ead8cb;
	}
	.intro {
		max-width: 720px;
		padding: 54px 0 36px;
	}
	.eyebrow {
		margin: 0 0 13px;
		color: #58706d;
		font:
			700 10px/1.4 ui-monospace,
			SFMono-Regular,
			Menlo,
			monospace;
		letter-spacing: 0.12em;
	}
	.eyebrow span {
		color: #c16a43;
	}
	h1 {
		margin: 0;
		color: #18383b;
		font-family: Georgia, "Times New Roman", serif;
		font-size: clamp(43px, 7vw, 72px);
		font-weight: 500;
		letter-spacing: -0.055em;
		line-height: 0.99;
	}
	.intro-copy {
		max-width: 610px;
		margin: 22px 0 0;
		color: #506563;
		font-size: 15px;
		line-height: 1.7;
	}
	.notice {
		display: flex;
		align-items: flex-start;
		gap: 16px;
		padding: 20px 22px;
		border: 1px solid #d3ded8;
		border-left: 4px solid #1c5857;
		background: #fff;
	}
	.notice strong {
		color: #1c3839;
		font-size: 14px;
	}
	.notice p {
		margin: 5px 0 0;
		color: #60716e;
		font-size: 13px;
		line-height: 1.55;
	}
	.notice-action {
		align-items: center;
		justify-content: space-between;
		gap: 22px;
	}
	.notice-error {
		border-left-color: #b84d39;
	}
	.notice-error a {
		display: inline-block;
		margin-top: 11px;
		color: #9c3e30;
		font-size: 13px;
		font-weight: 700;
	}
	.spinner {
		width: 18px;
		height: 18px;
		flex: none;
		border: 2px solid #d4e0dc;
		border-top-color: #1c5857;
		border-radius: 50%;
		animation: spin 0.8s linear infinite;
	}
	@keyframes spin {
		to {
			transform: rotate(360deg);
		}
	}
	.button-link,
	.button-primary {
		display: inline-flex;
		min-height: 42px;
		align-items: center;
		justify-content: center;
		gap: 10px;
		padding: 0 16px;
		border: 0;
		border-radius: 4px;
		background: #1c5857;
		color: #fff;
		font-size: 12px;
		font-weight: 700;
		text-decoration: none;
		cursor: pointer;
	}
	.button-primary:disabled {
		cursor: wait;
		opacity: 0.65;
	}
	.patient-card {
		display: grid;
		grid-template-columns: 1fr minmax(260px, 0.8fr);
		gap: 28px;
		align-items: end;
		margin-top: 4px;
		padding: 25px 28px;
		background: #1d4445;
		color: #f3f3eb;
	}
	.patient-card .eyebrow {
		color: #a5c2b9;
	}
	.patient-card h2 {
		margin: 0;
		font-family: Georgia, "Times New Roman", serif;
		font-size: 31px;
		font-weight: 500;
		letter-spacing: -0.035em;
	}
	.patient-meta {
		margin-top: 8px;
		color: #c5d6cf;
		font-size: 13px;
	}
	.scope-block {
		padding-left: 22px;
		border-left: 1px solid #54706b;
	}
	.scope-label {
		color: #a5c2b9;
		font:
			700 10px/1.4 ui-monospace,
			SFMono-Regular,
			Menlo,
			monospace;
		letter-spacing: 0.1em;
		text-transform: uppercase;
	}
	.scope-block p {
		margin: 8px 0 0;
		color: #f0f1e8;
		font:
			11px/1.7 ui-monospace,
			SFMono-Regular,
			Menlo,
			monospace;
		overflow-wrap: anywhere;
	}
	.section-heading {
		display: flex;
		align-items: end;
		justify-content: space-between;
		gap: 22px;
		margin: 42px 0 16px;
	}
	.section-heading .eyebrow {
		margin-bottom: 7px;
	}
	.section-heading h2,
	.sharing h2 {
		margin: 0;
		color: #1c3839;
		font-family: Georgia, "Times New Roman", serif;
		font-size: 30px;
		font-weight: 500;
		letter-spacing: -0.03em;
	}
	.section-note {
		max-width: 300px;
		margin: 0;
		color: #71817d;
		font-size: 12px;
		line-height: 1.5;
		text-align: right;
	}
	.record-grid {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 12px;
	}
	.record-card {
		min-height: 230px;
		padding: 21px 22px 17px;
		border: 1px solid #d7dfda;
		background: #fff;
	}
	.card-heading {
		display: flex;
		align-items: flex-start;
		gap: 13px;
		padding-bottom: 15px;
		border-bottom: 1px solid #e7ece9;
	}
	.card-index {
		padding-top: 2px;
		color: #b56b48;
		font:
			700 11px/1.4 ui-monospace,
			SFMono-Regular,
			Menlo,
			monospace;
	}
	.card-heading h3 {
		margin: 0;
		color: #1e4140;
		font-size: 15px;
		font-weight: 700;
	}
	.card-status {
		display: inline-block;
		margin-top: 5px;
		color: #70817d;
		font:
			10px/1.4 ui-monospace,
			SFMono-Regular,
			Menlo,
			monospace;
	}
	.record-list {
		display: grid;
		gap: 11px;
		margin: 16px 0 0;
		padding: 0;
		list-style: none;
	}
	.record-list li {
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		gap: 12px;
		color: #334b49;
		font-size: 12px;
		line-height: 1.45;
	}
	.record-list li div {
		display: grid;
		gap: 3px;
	}
	.record-list strong {
		color: #294340;
		font-size: 12px;
		font-weight: 650;
	}
	.record-list span {
		color: #72807c;
		font-size: 11px;
	}
	.flag {
		flex: none;
		padding: 4px 6px;
		border-radius: 2px;
		background: #f5e4d9;
		color: #934b30 !important;
		font:
			700 9px/1.2 ui-monospace,
			SFMono-Regular,
			Menlo,
			monospace !important;
	}
	.empty-copy {
		margin: 16px 0 0;
		color: #966348;
		font-size: 12px;
		line-height: 1.55;
	}
	.card-footnote {
		margin: 16px 0 0;
		padding-top: 11px;
		border-top: 1px solid #eef1ef;
		color: #7a8783;
		font-size: 10px;
		line-height: 1.55;
	}
	.sharing {
		display: grid;
		grid-template-columns: 1fr auto;
		gap: 30px;
		align-items: center;
		margin-top: 30px;
		padding: 26px 28px;
		border: 1px solid #cbd8d1;
		background: #e4ece7;
	}
	.sharing .eyebrow {
		color: #a05e3d;
	}
	.sharing h2 {
		font-size: 27px;
	}
	.sharing-copy > p:not(.eyebrow):not(.privacy-warning):not(.error-copy) {
		max-width: 620px;
		margin: 10px 0 17px;
		color: #526864;
		font-size: 12px;
		line-height: 1.65;
	}
	.privacy-warning {
		max-width: 620px;
		margin: 12px 0 0;
		color: #934b30;
		font-size: 11px;
		font-weight: 650;
		line-height: 1.5;
	}
	.error-copy {
		margin: 10px 0 0;
		color: #9b3f31;
		font-size: 12px;
	}
	.qr-result {
		display: grid;
		justify-items: center;
		gap: 9px;
		padding: 12px;
		background: #fff;
	}
	.qr-result img {
		width: 176px;
		height: 176px;
		image-rendering: pixelated;
	}
	.qr-result a {
		color: #1c5857;
		font-size: 11px;
		font-weight: 700;
	}
	.footer {
		display: flex;
		justify-content: space-between;
		gap: 16px;
		margin: 28px 0 35px;
		padding-top: 13px;
		border-top: 1px solid #d5ded9;
		color: #7b8884;
		font-size: 10px;
		line-height: 1.5;
	}
	.footer p {
		margin: 0;
	}
	.footer span {
		color: #ba6943;
	}
	@media (max-width: 680px) {
		.shell {
			width: min(100% - 30px, 560px);
		}
		.topbar {
			height: 64px;
		}
		.environment {
			max-width: 145px;
			font-size: 9px;
		}
		.intro {
			padding: 40px 0 28px;
		}
		.intro-copy {
			font-size: 14px;
		}
		.notice-action,
		.section-heading {
			align-items: flex-start;
			flex-direction: column;
		}
		.patient-card {
			grid-template-columns: 1fr;
			gap: 18px;
			padding: 21px;
		}
		.scope-block {
			padding: 15px 0 0;
			border-top: 1px solid #54706b;
			border-left: 0;
		}
		.record-grid {
			grid-template-columns: 1fr;
		}
		.record-card {
			min-height: 0;
		}
		.section-note {
			text-align: left;
		}
		.sharing {
			grid-template-columns: 1fr;
			padding: 22px;
		}
		.qr-result {
			justify-self: start;
		}
		.footer {
			flex-direction: column;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.spinner {
			animation: none;
		}
	}
</style>
