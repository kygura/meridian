// Spots (ADR 0027) under a trip stop: the natural places visited from it, and a picker for the
// ones within reach. A spot keeps its own climate; the stop only says where you sleep.

import { useEffect, useMemo, useState } from "react";
import "./StopSpots.css";
import { useMeridianStore } from "../../../store";
import { Chip, Select } from "../../../ui";
import { IconPin } from "../../../ui/icons";
import { spanMonths } from "../../../lib/season";
import {
  bestMonthsLabel,
  LANDSCAPE_LABEL,
  loadSpotComfort,
  spotInSeason,
  spotsNear,
  spotsOf,
  type SpotComfort,
} from "../../../lib/spots";
import type { Spot, Trip, TripNode } from "../../../types";

function useSpotComfort(): SpotComfort {
  const [comfort, setComfort] = useState<SpotComfort>({});
  useEffect(() => {
    let live = true;
    void loadSpotComfort().then((c) => live && setComfort(c));
    return () => {
      live = false;
    };
  }, []);
  return comfort;
}

/** Mean comfort over the stop's months from the spot's own cell; null where either is missing. */
function comfortIn(scores: number[] | null | undefined, months: number[]): number | null {
  if (!scores || !months.length) return null;
  return Math.round(months.reduce((s, m) => s + (scores[m - 1] ?? 0), 0) / months.length);
}

function spotTitle(spot: Spot, comfort: number | null, fit: boolean | null): string {
  return [
    spot.why,
    `${LANDSCAPE_LABEL[spot.landscape]} · best ${bestMonthsLabel(spot)}`,
    fit === false ? "Outside its best months for this stop" : "",
    comfort !== null ? `Comfort ${comfort} in this stop's months` : "",
  ]
    .filter(Boolean)
    .join("\n");
}

export function StopSpots({ trip, index, node }: { trip: Trip; index: number; node: TripNode }) {
  const comfort = useSpotComfort();
  const attached = useMemo(() => spotsOf(node.spotIds), [node.spotIds]);
  const near = useMemo(() => spotsNear(node.lat, node.lng).filter((x) => !node.spotIds?.includes(x.spot.id)), [node.lat, node.lng, node.spotIds]);
  const months = node.months ? spanMonths(node.months) : [];

  if (!attached.length && !near.length) return null;

  const setIds = (ids: string[]) => useMeridianStore.getState().patchStop(trip.id, index, { spotIds: ids.length ? ids : undefined });
  const fitOf = (spot: Spot): boolean | null => (months.length ? months.some((m) => spotInSeason(spot, m)) : null);

  return (
    <div className="trips-spots" role="group" aria-label={`Spots from ${node.name}`}>
      <span className="trips-spots-label">
        <IconPin size={12} /> Spots
      </span>
      {attached.map((spot) => {
        const fit = fitOf(spot);
        return (
          // Chip with onRemove takes no extra attributes, so the explanation sits on a wrapper.
          <span key={spot.id} title={spotTitle(spot, comfortIn(comfort[spot.id], months), fit)}>
            <Chip
              className={fit === false ? "trips-spot is-off-season" : "trips-spot"}
              onRemove={() => setIds((node.spotIds ?? []).filter((id) => id !== spot.id))}
            >
              {spot.name}
            </Chip>
          </span>
        );
      })}
      {near.length ? (
        <Select
          size="sm"
          className="trips-spots-add"
          aria-label={`Add a spot near ${node.name}`}
          value=""
          onChange={(e) => e.target.value && setIds([...(node.spotIds ?? []), e.target.value])}
        >
          <option value="">{attached.length ? "Add another…" : `Add a spot near ${node.name}…`}</option>
          {near.map(({ spot, km }) => (
            <option key={spot.id} value={spot.id}>
              {`${spot.name} · ${Math.round(km)} km · best ${bestMonthsLabel(spot)}${fitOf(spot) === false ? " (off season)" : ""}`}
            </option>
          ))}
        </Select>
      ) : null}
    </div>
  );
}
