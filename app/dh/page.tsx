import type { Metadata } from "next";
import { DhConsole } from "@/components/soulhunter/dh-console";

export const metadata: Metadata = {
  title: "狩魂者管理台",
  robots: {
    index: false,
    follow: false,
  },
};

export default function DhPage() {
  return <DhConsole />;
}
