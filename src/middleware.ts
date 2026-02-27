import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

const SESSION_COOKIE_NAME = "myapp_session";

const publicPaths = ["/login", "/api/auth"];

export function middleware(request: NextRequest) {
	const { pathname } = request.nextUrl;

	const isPublicPath = publicPaths.some(
		(path) => pathname === path || pathname.startsWith(path + "/"),
	);

	if (isPublicPath) {
		return NextResponse.next();
	}

	const sessionCookie = request.cookies.get(SESSION_COOKIE_NAME);

	if (!sessionCookie?.value) {
		const loginUrl = new URL("/login", request.url);
		return NextResponse.redirect(loginUrl);
	}

	return NextResponse.next();
}

export const config = {
	matcher: [
		"/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
	],
};
