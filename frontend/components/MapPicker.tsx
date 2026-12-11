"use client";

import { useEffect, useRef } from "react";
import type { LeafletMouseEvent, Map as LeafletMap, Marker } from "leaflet";
import "leaflet/dist/leaflet.css";

export interface MapCoordinates {
  latitude: number;
  longitude: number;
}

interface MapPickerProps {
  value: MapCoordinates | null;
  onChange: (coordinates: MapCoordinates) => void;
  height?: string;
}

const BENGALURU_CENTER: [number, number] = [12.9716, 77.5946];

export default function MapPicker({
  value,
  onChange,
  height = "16rem",
}: MapPickerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<LeafletMap | null>(null);
  const markerRef = useRef<Marker | null>(null);
  const onChangeRef = useRef(onChange);
  const valueRef = useRef(value);

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  useEffect(() => {
    valueRef.current = value;
  }, [value]);

  useEffect(() => {
    let cancelled = false;
    let resizeTimer: ReturnType<typeof setTimeout> | null = null;

    void (async () => {
      const L = (await import("leaflet")).default;
      if (cancelled || !containerRef.current || mapRef.current) return;

      // Read the latest value after the async import so a pin dropped while
      // Leaflet was loading still becomes the initial marker position.
      const latest = valueRef.current;
      const start = latest
        ? ([latest.latitude, latest.longitude] as [number, number])
        : BENGALURU_CENTER;

      const map = L.map(containerRef.current, {
        center: start,
        zoom: latest ? 15 : 12,
        scrollWheelZoom: true,
      });

      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: "&copy; OpenStreetMap contributors",
        maxZoom: 19,
      }).addTo(map);

      const marker = L.marker(start, {
        draggable: true,
        icon: L.divIcon({
          className: "",
          html: `<div style="display:flex;align-items:center;justify-content:center;width:34px;height:34px;border-radius:9999px;background:#4f46e5;border:3px solid white;box-shadow:0 6px 16px rgba(15,23,42,.35);font-size:16px;">📍</div>`,
          iconSize: [34, 34],
          iconAnchor: [17, 17],
        }),
        title: "Drag the pin to the exact spot",
      }).addTo(map);

      marker.on("dragend", () => {
        const point = marker.getLatLng();
        onChangeRef.current({ latitude: point.lat, longitude: point.lng });
      });

      map.on("click", (event: LeafletMouseEvent) => {
        marker.setLatLng(event.latlng);
        onChangeRef.current({
          latitude: event.latlng.lat,
          longitude: event.latlng.lng,
        });
      });

      mapRef.current = map;
      markerRef.current = marker;

      // If a coordinate arrived while the map was initialising, apply it now.
      const settled = valueRef.current;
      if (settled) {
        marker.setLatLng([settled.latitude, settled.longitude]);
        map.setView([settled.latitude, settled.longitude], 15);
      }

      // The card is sometimes mounted while hidden by a tab; make sure tiles
      // fill the container once layout settles.
      resizeTimer = setTimeout(() => map.invalidateSize(), 120);
    })();

    return () => {
      cancelled = true;
      if (resizeTimer) clearTimeout(resizeTimer);
      mapRef.current?.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
    // The map is created once; later changes are handled by the sync effect.
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const marker = markerRef.current;
    if (!map || !marker || !value) return;

    const current = marker.getLatLng();
    if (
      Math.abs(current.lat - value.latitude) > 1e-7 ||
      Math.abs(current.lng - value.longitude) > 1e-7
    ) {
      marker.setLatLng([value.latitude, value.longitude]);
    }

    const center = map.getCenter();
    if (center.distanceTo([value.latitude, value.longitude]) > 250) {
      map.setView([value.latitude, value.longitude], 15);
    }
  }, [value]);

  return (
    <div className="relative">
      <div
        ref={containerRef}
        style={{ height }}
        className="z-0 w-full overflow-hidden rounded-xl border border-slate-200"
      />
      {!value && (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 rounded-b-xl bg-slate-900/70 px-3 py-1.5 text-center text-[11px] font-medium text-white">
          Tap the map to drop a pin, or use “Use my location”.
        </div>
      )}
    </div>
  );
}
