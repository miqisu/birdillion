import "server-only";

export function isAdminEnabled(): boolean {
    return (
        process.env.NODE_ENV === "development" &&
        process.env.ENABLE_LOCAL_ADMIN === "true"
    );
}