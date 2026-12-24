import { ensureSchema, isDbConfigured } from "@/lib/db";
import { getCurrentUser } from "@/lib/server-auth";

export const dynamic = "force-dynamic";

export async function GET() {
  if (!isDbConfigured()) {
    return Response.json({ configured: false, user: null });
  }

  try {
    await ensureSchema();
    const user = await getCurrentUser();
    return Response.json({
      configured: true,
      user: user
        ? {
            id: user.publicId,
            username: user.username,
            email: user.email,
          }
        : null,
    });
  } catch (error) {
    console.error("Failed to load account:", error);
    return Response.json({ configured: true, user: null });
  }
}
