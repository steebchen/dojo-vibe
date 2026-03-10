import { CodeSandbox } from "@codesandbox/sdk";

let sdk: CodeSandbox | null = null;

export function getCodeSandboxSdk(): CodeSandbox {
	if (sdk) {
		return sdk;
	}

	const csbApiKey = process.env.CSB_API_KEY;
	const togetherApiKey = process.env.TOGETHER_API_KEY;
	const togetherBaseUrl = process.env.TOGETHER_CODE_SANDBOX_BASE_URL;

	if (!csbApiKey && !togetherApiKey) {
		throw new Error("Code Sandbox credentials are missing. Set CSB_API_KEY or TOGETHER_API_KEY.");
	}

	sdk = new CodeSandbox(csbApiKey, {
		...(togetherBaseUrl ? { baseUrl: togetherBaseUrl } : {}),
		...(togetherApiKey ? { headers: { Authorization: `Bearer ${togetherApiKey}` } } : {}),
	});

	return sdk;
}
