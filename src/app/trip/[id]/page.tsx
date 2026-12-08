"use client";

import { useParams } from "next/navigation";
import { TripApp } from "@/components/trip/TripApp";

export default function TripPage() {
  const { id } = useParams<{ id: string }>();
  return <TripApp tripId={id} />;
}
