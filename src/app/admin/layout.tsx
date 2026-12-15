import { notFound } from "next/navigation";
import { isAdminEnabled } from "@/lib/admin";
import type { ReactNode } from "react";

export default function AdminLayout({
    children,
}: {
    children: ReactNode;
}) {
    if (!isAdminEnabled()) {
        notFound();
    }

    return <>{children}</>;
}