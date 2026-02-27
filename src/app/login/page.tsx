"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Controller from "@cartridge/controller";

const controller = new Controller();

export default function LoginPage() {
	const router = useRouter();
	const [error, setError] = useState<string | null>(null);
	const [connecting, setConnecting] = useState(false);

	async function handleConnect() {
		setError(null);
		setConnecting(true);

		try {
			const account = await controller.connect();
			if (!account) {
				setError("Connection was cancelled");
				setConnecting(false);
				return;
			}

			const res = await fetch("/api/auth/connect", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					address: account.address,
					username: (controller as any).username?.() ?? null,
				}),
			});

			if (!res.ok) {
				const data = await res.json();
				setError(data.error || "Failed to authenticate");
				setConnecting(false);
				return;
			}

			router.push("/dashboard");
		} catch (err) {
			console.error("Connect error:", err);
			setError(err instanceof Error ? err.message : "Connection failed");
			setConnecting(false);
		}
	}

	return (
		<div className="flex min-h-screen flex-col items-center justify-center bg-gray-50">
			<div className="w-full max-w-md space-y-8 rounded-lg bg-white p-8 shadow-md">
				<div className="text-center">
					<h1 className="text-3xl font-bold text-gray-900">
						Welcome to Dojo Vibe Coder
					</h1>
					<p className="mt-2 text-gray-600">
						Connect your wallet to get started
					</p>
				</div>

				{error && (
					<div className="rounded-md bg-red-50 p-4">
						<p className="text-sm text-red-700">{error}</p>
					</div>
				)}

				<button
					onClick={handleConnect}
					disabled={connecting}
					className="flex w-full items-center justify-center gap-3 rounded-lg bg-black px-4 py-3 text-white transition-colors hover:bg-gray-800 disabled:opacity-50 disabled:cursor-not-allowed"
				>
					{connecting ? "Connecting..." : "Connect with Controller"}
				</button>
			</div>
		</div>
	);
}
