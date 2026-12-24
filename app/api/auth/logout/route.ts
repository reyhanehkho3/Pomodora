import { destroySession } from "@/lib/server-auth";

export async function POST() {
  try {
    await destroySession();
  } catch (error) {
    console.error("Logout failed:", error);
  }
  return Response.json({ ok: true });
}
