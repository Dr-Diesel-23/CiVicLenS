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
  /** Area to show before a pin is dropped (usually the selected locality). */
  center?: MapCoordinates;
  onChange: (coordinates: MapCoordinates) => void;
  height?: string;
}

const BENGALURU_CENTER: [number, number] = [12.9716, 77.5946];

export default function MapPicker({
  value,
  center,
  onChange,
  height = "16rem",
}: MapPickerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<LeafletMap | null>(null);
  const markerRef = useRef<Marker | null>(null);
  const onChangeRef = useRef(onChange);
  const valueRef = useRef(value);
  const centerRef = useRef(center);

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  useEffect(() => {
    valueRef.current = value;
  }, [value]);

  useEffect(() => {
    centerRef.current = center;
  }, [center]);

  useEffect(() => {
    let cancelled = false;
    let resizeTimer: ReturnType<typeof setTimeout> | null = null;
    let observer: ResizeObserver | null = null;

    void (async () => {
      const L = (await import("leaflet")).default;
      if (cancelled || !containerRef.current || mapRef.current) return;

      // Read the latest value after the async import so a pin dropped while
      // Leaflet was loading still becomes the initial marker position.
      const latest = valueRef.current;
      const fallbackCenter = centerRef.current
        ? ([centerRef.current.latitude, centerRef.current.longitude] as [
            number,
            number,
          ])
        : BENGALURU_CENTER;
      const start = latest
        ? ([latest.latitude, latest.longitude] as [number, number])
        : fallbackCenter;

      const map = L.map(containerRef.current, {
        center: start,
        zoom: latest ? 16 : 13,
        scrollWheelZoom: true,
      });

      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: "&copy; OpenStreetMap contributors",
        maxZoom: 19,
      }).addTo(map);

      // Keep the marker out of the map until the user actually picks a point.
      // Showing a marker at the city centre with no coordinates attached made
      // the map look mis-calibrated.
      const marker = L.marker(start, {
        draggable: true,
        icon: L.divIcon({
          className: "",
          html: `<div style="display:flex;align-items:center;justify-content:center;width:34px;height:34px;border-radius:9999px;background:#4f46e5;border:3px solid white;box-shadow:0 6px 16px rgba(15,23,42,.35);font-size:16px;">📍</div>`,
          iconSize: [34, 34],
          iconAnchor: [17, 17],
        }),
        title: "Drag the pin to the exact spot",
      });
      if (latest) marker.addTo(map);

      function placeMarker(latlng: { lat: number; lng: number }) {
        marker.setLatLng(latlng);
        if (!map.hasLayer(marker)) marker.addTo(map);
      }

      marker.on("dragend", () => {
        const point = marker.getLatLng();
        onChangeRef.current({ latitude: point.lat, longitude: point.lng });
      });

      map.on("click", (event: LeafletMouseEvent) => {
        placeMarker(event.latlng);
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
        map.setView([settled.latitude, settled.longitude], 16);
      }

      // The card is sometimes mounted while hidden by a tab. Re-measure the
      // container whenever its size changes so tiles stay aligned with the map.
      observer = new ResizeObserver(() => map.invalidateSize());
      observer.observe(containerRef.current);
      resizeTimer = setTimeout(() => map.invalidateSize(), 150);
    })();

    return () => {
      cancelled = true;
      if (resizeTimer) clearTimeout(resizeTimer);
      observer?.disconnect();
      mapRef.current?.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
    // The map is created once; later changes are handled by the sync effects.
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const marker = markerRef.current;
    if (!map || !marker) return;

    if (!value) {
      if (map.hasLayer(marker)) map.removeLayer(marker);
      return;
    }

    const current = marker.getLatLng();
    if (
      Math.abs(current.lat - value.latitude) > 1e-7 ||
      Math.abs(current.lng - value.longitude) > 1e-7
    ) {
      marker.setLatLng([value.latitude, value.longitude]);
    }
    if (!map.hasLayer(marker)) marker.addTo(map);

    const distance = map
      .getCenter()
      .distanceTo([value.latitude, value.longitude]);
    if (distance > 120) {
      map.setView([value.latitude, value.longitude], Math.max(map.getZoom(), 15));
    }
  }, [value]);

  // Recenter on the chosen locality while no pin has been dropped.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || value || !center) return;
    const target: [number, number] = [center.latitude, center.longitude];
    map.setView(target, Math.max(map.getZoom(), 13));
  }, [center, value]);

  return (
    <div className="relative">
      <div
        ref={containerRef}
        style={{ height }}
        className="z-0 w-full overflow-hidden rounded-xl border border-slate-200"
      />
      {!value && (
        <>
          <div className="pointer-events-none absolute inset-0 z-[400] flex items-center justify-center">
            <div className="h-7 w-7 rounded-full border-[3px] border-indigo-500 bg-white/60 shadow-lg" />
          </div>
          <div className="pointer-events-none absolute inset-x-0 bottom-0 z-[500] rounded-b-xl bg-slate-900/70 px-3 py-1.5 text-center text-[11px] font-medium text-white">
            Tap the map to drop a pin, or use “Use my location”.
          </div>
        </>
      )}
    </div>
  );
}
