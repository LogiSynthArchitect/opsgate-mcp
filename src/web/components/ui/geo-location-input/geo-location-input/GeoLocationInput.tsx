import { MOTION_DURATION } from "../../../../lib/motionTokens";
import React, { useState } from "react";
import { Select } from "@base-ui/react/select";
import { motion, useReducedMotion } from "motion/react";
import { ArrowRight, Check, ChevronDown, Lock, MapPin, ShieldAlert } from "lucide-react";
import "./GeoLocationInput.css";

export interface GeoLocationInputProps {
  /** Controlled latitude coordinate. */
  latitude?: number | string;
  /** Controlled longitude coordinate. */
  longitude?: number | string;
  /** Measured or estimated accuracy radius in meters. */
  accuracyMeters?: number;
  /** Maximum allowed accuracy radius before warning state triggers. */
  maxAccuracyMeters?: number;
  /** Validation error flag. */
  error?: boolean;
  /** Optional callback when coordinates or radius update. */
  onChange?: (next: { latitude: string; longitude: string; radiusKm: string }) => void;
  /** Optional map preview slot. */
  mapPreview?: React.ReactNode;
  /** Optional accuracy / privacy notice slot. */
  accuracyNotice?: React.ReactNode;
  /** Optional inline error copy slot. */
  errorText?: React.ReactNode;
}

const RADIUS_OPTIONS = [
  { value: "5", label: "Within 5 km" },
  { value: "25", label: "Within 25 km" },
  { value: "50", label: "Within 50 km" },
];

export function GeoLocationInput({
  latitude = "52.5200",
  longitude = "13.4050",
  accuracyMeters = 18,
  maxAccuracyMeters = 50,
  error = false,
  onChange,
  mapPreview,
  accuracyNotice,
  errorText,
}: GeoLocationInputProps) {
  const prefersReduced = useReducedMotion();
  const [query, setQuery] = useState(`${latitude}, ${longitude}`);
  const [radiusKm, setRadiusKm] = useState("25");
  const isLowAccuracy = accuracyMeters > maxAccuracyMeters;

  const emit = (nextQuery: string, nextRadius: string) => {
    const [lat = String(latitude), lng = String(longitude)] = nextQuery
      .split(",")
      .map((s) => s.trim());
    onChange?.({ latitude: lat, longitude: lng, radiusKm: nextRadius });
  };

  return (
    <div className={["hc-geo", error ? "has-error" : ""].filter(Boolean).join(" ")}>
      <div className="hc-geo-bar">
        <label className="hc-geo-field">
          <MapPin size={16} strokeWidth={1.85} className="hc-geo-pin" aria-hidden="true" />
          <input
            type="text"
            className="hc-geo-input"
            value={query}
            placeholder="Postal code or lat, lng"
            aria-label="Service region or coordinates"
            onChange={(e) => {
              setQuery(e.target.value);
              emit(e.target.value, radiusKm);
            }}
          />
        </label>

        <Select.Root
          value={radiusKm}
          onValueChange={(next) => {
            if (!next) return;
            setRadiusKm(next);
            emit(query, next);
          }}
        >
          <Select.Trigger className="hc-geo-radius" aria-label="Search radius">
            <Select.Value>
              {(val) => `Within ${val ?? radiusKm} km`}
            </Select.Value>
            <Select.Icon className="hc-geo-chevron" aria-hidden="true">
              <ChevronDown size={15} strokeWidth={1.9} />
            </Select.Icon>
          </Select.Trigger>
          <Select.Portal>
            <Select.Positioner sideOffset={6} align="start">
              <Select.Popup className="hc-geo-popup">
                <Select.List className="hc-geo-list">
                  {RADIUS_OPTIONS.map((opt) => (
                    <Select.Item key={opt.value} value={opt.value} className="hc-geo-item">
                      <Select.ItemText>{opt.label}</Select.ItemText>
                      <Select.ItemIndicator className="hc-geo-check" aria-hidden="true">
                        <Check size={14} strokeWidth={2.2} />
                      </Select.ItemIndicator>
                    </Select.Item>
                  ))}
                </Select.List>
              </Select.Popup>
            </Select.Positioner>
          </Select.Portal>
        </Select.Root>

        <motion.button
          type="button"
          className="hc-geo-submit"
          whileTap={prefersReduced ? undefined : { scale: 0.97 }}
          transition={prefersReduced ? { duration: MOTION_DURATION.micro } : { type: "spring", stiffness: 420, damping: 30 }}
          onClick={() => emit(query, radiusKm)}
        >
          <span>Set area</span>
          <ArrowRight size={15} strokeWidth={2} aria-hidden="true" />
        </motion.button>
      </div>

      <div className="hc-geo-meta">
        <span className={["hc-geo-badge", isLowAccuracy ? "is-warn" : ""].filter(Boolean).join(" ")}>
          {isLowAccuracy ? <ShieldAlert size={13} strokeWidth={2} aria-hidden="true" /> : null}
          <span>Accuracy ±{accuracyMeters}m</span>
        </span>
        {accuracyNotice ? (
          <span className="hc-geo-notice">{accuracyNotice}</span>
        ) : (
          <span className="hc-geo-notice">
            <Lock size={12} strokeWidth={2} aria-hidden="true" />
            <span>Your location stays inside this workspace.</span>
          </span>
        )}
      </div>

      {error && errorText ? (
        <p className="hc-geo-error" role="alert">{errorText}</p>
      ) : null}

      {mapPreview ? <div className="hc-geo-map">{mapPreview}</div> : null}
    </div>
  );
}

export default GeoLocationInput;
