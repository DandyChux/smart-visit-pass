import { ready } from "fhirclient/browser";

export type FieldStatus<T> =
	| { status: "ok"; data: T[] }
	| { status: "empty"; reason: string }
	| { status: "error"; reason: string };

export interface MedicationRecord {
	name: string;
	status: string;
	instructions?: string;
}

export interface AllergyRecord {
	name: string;
	clinicalStatus: string;
	criticality?: string;
}

export interface ConditionRecord {
	name: string;
	clinicalStatus: string;
}

export interface VitalRecord {
	name: string;
	value: string;
	date?: string;
}

export interface VisitSummary {
	patientName: string;
	birthDate?: string;
	medications: FieldStatus<MedicationRecord>;
	allergies: FieldStatus<AllergyRecord>;
	conditions: FieldStatus<ConditionRecord>;
	vitals: FieldStatus<VitalRecord>;
	grantedScopes: string[];
}

type Coding = {
	display?: string;
	code?: string;
};

type CodeableConcept = {
	text?: string;
	coding?: Coding[];
};

type FhirResource = {
	id?: string;
	resourceType?: string;
	name?: Array<{ given?: string[]; family?: string }>;
	birthDate?: string;
	medicationCodeableConcept?: CodeableConcept;
	medicationReference?: { display?: string };
	dosageInstruction?: Array<{ text?: string }>;
	status?: string;
	clinicalStatus?: CodeableConcept;
	criticality?: string;
	code?: CodeableConcept;
	valueQuantity?: {
		value?: number;
		unit?: string;
		code?: string;
	};
	valueCodeableConcept?: CodeableConcept;
	valueString?: string;
	valueInteger?: number;
	valueBoolean?: boolean;
	effectiveDateTime?: string;
	issued?: string;
};

type BundleResponse = {
	entry?: Array<{ resource?: FhirResource }>;
};

type SmartClient = Awaited<ReturnType<typeof ready>>;

function conceptDisplay(concept?: CodeableConcept): string | undefined {
	return (
		concept?.text?.trim() ||
		concept?.coding
			?.find((coding) => coding.display?.trim())
			?.display?.trim() ||
		concept?.coding?.find((coding) => coding.code?.trim())?.code?.trim()
	);
}

async function safeBundleRead<T>(
	client: SmartClient,
	query: string,
	mapResource: (resource: FhirResource) => T | null,
	emptyReason: string,
	errorReason: string,
): Promise<FieldStatus<T>> {
	try {
		const response = (await client.request(query, {
			flat: false,
		})) as BundleResponse;

		const resources = Array.isArray(response?.entry)
			? response.entry
					.map((entry) => entry.resource)
					.filter((resource): resource is FhirResource =>
						Boolean(resource),
					)
			: [];

		const data = resources
			.map(mapResource)
			.filter((item): item is T => item !== null);

		return data.length > 0
			? { status: "ok", data }
			: { status: "empty", reason: emptyReason };
	} catch {
		return { status: "error", reason: errorReason };
	}
}

function medicationFromResource(
	resource: FhirResource,
): MedicationRecord | null {
	const name =
		conceptDisplay(resource.medicationCodeableConcept) ||
		resource.medicationReference?.display?.trim();

	if (!name) return null;

	const instructions = resource.dosageInstruction
		?.map((instruction) => instruction.text?.trim())
		.filter((text): text is string => Boolean(text))
		.join("; ");

	return {
		name,
		status: resource.status || "Status not supplied",
		...(instructions ? { instructions } : {}),
	};
}

function allergyFromResource(resource: FhirResource): AllergyRecord | null {
	const name = conceptDisplay(resource.code);
	if (!name) return null;

	return {
		name,
		clinicalStatus:
			conceptDisplay(resource.clinicalStatus) || "Status not supplied",
		...(resource.criticality ? { criticality: resource.criticality } : {}),
	};
}

function conditionFromResource(resource: FhirResource): ConditionRecord | null {
	const name = conceptDisplay(resource.code);
	if (!name) return null;

	return {
		name,
		clinicalStatus:
			conceptDisplay(resource.clinicalStatus) || "Status not supplied",
	};
}

function vitalFromResource(resource: FhirResource): VitalRecord | null {
	const name = conceptDisplay(resource.code);
	if (!name) return null;

	const quantity = resource.valueQuantity;
	const value = quantity
		? `${quantity.value ?? "Value not supplied"} ${quantity.unit ?? quantity.code ?? ""}`.trim()
		: conceptDisplay(resource.valueCodeableConcept) ||
			resource.valueString ||
			(resource.valueInteger !== undefined
				? String(resource.valueInteger)
				: resource.valueBoolean !== undefined
					? String(resource.valueBoolean)
					: "");

	if (!value) return null;

	const date = resource.effectiveDateTime || resource.issued;

	return {
		name,
		value,
		...(date ? { date: date.slice(0, 10) } : {}),
	};
}

export async function loadVisitSummary(): Promise<VisitSummary> {
	const client = await ready();
	const patient = (await client.patient.read()) as FhirResource;
	const patientId = patient.id || client.getPatientId();

	if (!patientId) {
		throw new Error(
			"SMART authorization completed, but no patient ID was provided in the launch context.",
		);
	}

	const patientName =
		patient.name
			?.map((name) =>
				[...(name.given ?? []), name.family ?? ""].join(" ").trim(),
			)
			.find(Boolean) || "Name not recorded";

	const patientQuery = new URLSearchParams({
		patient: patientId,
		_count: "50",
	});

	const [medications, allergies, conditions, vitals] = await Promise.all([
		safeBundleRead(
			client,
			`MedicationRequest?${new URLSearchParams({
				patient: patientId,
				status: "active",
				_count: "50",
			})}`,
			medicationFromResource,
			"No active MedicationRequest records were returned. This does not confirm absence of therapy.",
			"Could not retrieve MedicationRequest records. Check the patient/MedicationRequest.read scope.",
		),
		safeBundleRead(
			client,
			`AllergyIntolerance?${patientQuery}`,
			allergyFromResource,
			"No AllergyIntolerance records were returned. This does not mean “No Known Allergies.”",
			"Could not retrieve AllergyIntolerance records. Treat allergy status as unknown.",
		),
		safeBundleRead(
			client,
			`Condition?${new URLSearchParams({
				patient: patientId,
				"clinical-status": "active",
				_count: "50",
			})}`,
			conditionFromResource,
			"No active Condition records were returned. This does not confirm absence of conditions.",
			"Could not retrieve Condition records. Check the patient/Condition.read scope.",
		),
		safeBundleRead(
			client,
			`Observation?${new URLSearchParams({
				patient: patientId,
				category: "vital-signs",
				_sort: "-date",
				_count: "10",
			})}`,
			vitalFromResource,
			"No vital-sign Observation records were returned.",
			"Could not retrieve vital-sign Observation records. Check the patient/Observation.read scope.",
		),
	]);

	const state = client.state as unknown as
		{ tokenResponse?: { scope?: string } } | undefined;
	const grantedScopes =
		state?.tokenResponse?.scope?.split(/\s+/).filter(Boolean) ?? [];

	return {
		patientName,
		birthDate: patient.birthDate,
		medications,
		allergies,
		conditions,
		vitals,
		grantedScopes,
	};
}
