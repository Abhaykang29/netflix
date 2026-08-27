import { Suspense } from "react";
import PhoneController from "@/components/PhoneController";

export default function JoinPage() {
  return <Suspense fallback={<main className="phone-controller"><p>Opening the gate…</p></main>}><PhoneController /></Suspense>;
}
