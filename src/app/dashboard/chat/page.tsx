import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { ChatPage } from "./ChatPage";

export default async function ChatRoute() {
	const session = await getSession();
	if (!session) {
		redirect("/login");
	}

	return <ChatPage />;
}
